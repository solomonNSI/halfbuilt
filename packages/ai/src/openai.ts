import OpenAI, { APIConnectionError, APIError } from "openai";
import type { ReviewerStatus } from "./types";

const REQUEST_TIMEOUT_MS = 20_000;
export const DEEP_TIMEOUT_MS = 45_000;
const BREAKER_MS = 5 * 60 * 1000;
const RETRY_BUDGET_MS = 20_000;
const RATE_LIMIT_RETRIES = 4;
const SERVER_RETRIES = 2;
const MAX_IN_FLIGHT = 8;
const BACKOFF_MS = [1_000, 2_000, 4_000, 8_000] as const;

let client: OpenAI | undefined;
let breakerOpenUntil = 0;
let inFlight = 0;
const waiters: Array<() => void> = [];

export class ModelOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelOutputError";
  }
}

export function isStubMode(): boolean {
  return process.env.HALFBUILT_LLM_STUB === "1" || !process.env.OPENAI_API_KEY;
}

export function isBreakerOpen(now = Date.now()): boolean {
  return now < breakerOpenUntil;
}

export function reviewerStatus(): ReviewerStatus {
  const open = isBreakerOpen();
  return {
    mode: isStubMode() ? "stub" : "openai",
    breakerOpenUntil: open ? new Date(breakerOpenUntil).toISOString() : null,
  };
}

export function reviewModel(): string {
  return process.env.OPENAI_REVIEW_MODEL?.trim() || "gpt-4o-mini";
}

export function reportModel(override?: string): string {
  return override?.trim() || process.env.OPENAI_REPORT_MODEL?.trim() || "gpt-5.5";
}

export function embedModel(): string {
  return process.env.OPENAI_EMBED_MODEL?.trim() || "text-embedding-3-small";
}

export function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
    client = new OpenAI({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 });
  }
  return client;
}

export function requestOptions(timeout = REQUEST_TIMEOUT_MS): { timeout: number; maxRetries: number } {
  return { timeout, maxRetries: 0 };
}

function tripBreaker(now = Date.now()): void {
  breakerOpenUntil = now + BREAKER_MS;
}

function errorText(err: unknown): string {
  if (err instanceof APIError) {
    const body = err.error && typeof err.error === "object" ? JSON.stringify(err.error) : "";
    return `${err.status ?? ""} ${err.code ?? ""} ${err.type ?? ""} ${err.message} ${body}`.toLowerCase();
  }
  if (err instanceof Error) return err.message.toLowerCase();
  return String(err).toLowerCase();
}

/** 429 insufficient_quota, 401, and billing failures. These open the breaker. */
export function isQuotaOrBilling(err: unknown): boolean {
  if (err instanceof APIError && (err.status === 401 || err.status === 402)) return true;
  const text = errorText(err);
  return (
    text.includes("insufficient_quota") ||
    text.includes("exceeded your current quota") ||
    text.includes("billing_hard_limit") ||
    text.includes("billing")
  );
}

function isRateLimited(err: unknown): boolean {
  if (isQuotaOrBilling(err)) return false;
  if (err instanceof APIError && err.status === 429) return true;
  return errorText(err).includes("rate_limit_exceeded");
}

function isServerOrTimeout(err: unknown): boolean {
  if (err instanceof APIConnectionError) return true;
  if (err instanceof APIError) {
    const status = err.status ?? 0;
    return status === 408 || status >= 500;
  }
  if (err instanceof Error) {
    const message = err.message.toLowerCase();
    return message.includes("timeout") || message.includes("econnreset") || message.includes("fetch failed");
  }
  return false;
}

function headerValue(err: unknown, name: string): string | null {
  if (!(err instanceof APIError) || !err.headers || typeof err.headers.get !== "function") return null;
  const value = err.headers.get(name);
  return value?.trim() ? value.trim() : null;
}

/** OpenAI reset headers look like "120ms", "1s", or "6m0s". */
function parseDurationMs(raw: string): number | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text) * 1000;
  let total = 0;
  let matched = false;
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)) {
    matched = true;
    const amount = Number(match[1]);
    const unit = match[2];
    if (unit === "ms") total += amount;
    else if (unit === "s") total += amount * 1000;
    else if (unit === "m") total += amount * 60_000;
    else total += amount * 3_600_000;
  }
  return matched ? total : null;
}

function headerDelayMs(err: unknown): number | null {
  const retryAfterMs = headerValue(err, "retry-after-ms");
  if (retryAfterMs) {
    const parsed = Number(retryAfterMs);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  const retryAfter = headerValue(err, "retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const when = Date.parse(retryAfter);
    if (!Number.isNaN(when)) return Math.max(0, when - Date.now());
  }
  for (const name of ["x-ratelimit-reset-requests", "x-ratelimit-reset-tokens"]) {
    const raw = headerValue(err, name);
    if (!raw) continue;
    const parsed = parseDurationMs(raw);
    if (parsed !== null) return parsed;
  }
  return null;
}

function backoffMs(attempt: number): number {
  const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)] ?? 8_000;
  return base + Math.floor(Math.random() * 250);
}

function waitMs(err: unknown, attempt: number, remaining: number): number {
  if (remaining <= 0) return 0;
  const hinted = headerDelayMs(err);
  const base = hinted !== null && hinted > 0 ? hinted : backoffMs(attempt);
  const jitter = hinted !== null && hinted > 0 ? Math.floor(Math.random() * 200) : 0;
  return Math.min(remaining, Math.max(0, base + jitter));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function acquireSlot(): Promise<void> {
  if (inFlight < MAX_IN_FLIGHT) {
    inFlight += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waiters.push(() => {
      inFlight += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  inFlight -= 1;
  const next = waiters.shift();
  if (next) next();
}

async function withSlot<T>(op: () => Promise<T>): Promise<T> {
  await acquireSlot();
  try {
    return await op();
  } finally {
    releaseSlot();
  }
}

/**
 * Quota/billing/401: one immediate retry, then the 5-minute breaker.
 * Other 429s: up to 4 backoff retries. 5xx/timeouts: 2 backoff retries.
 * Sleep across retries stays inside ~20s. At most 8 calls run at once.
 */
export async function callOpenAi<T>(op: () => Promise<T>): Promise<T> {
  return withSlot(() => runWithRetries(op));
}

async function runWithRetries<T>(op: () => Promise<T>): Promise<T> {
  let sawBilling = false;
  let quotaRetried = false;
  let rateRetries = 0;
  let serverRetries = 0;
  let outputRetries = 0;
  let spent = 0;

  try {
    for (;;) {
      try {
        return await op();
      } catch (err) {
        if (isQuotaOrBilling(err)) {
          sawBilling = true;
          if (quotaRetried) throw err;
          quotaRetried = true;
          continue;
        }
        if (isRateLimited(err) && rateRetries < RATE_LIMIT_RETRIES) {
          const wait = waitMs(err, rateRetries, RETRY_BUDGET_MS - spent);
          if (wait <= 0) throw err;
          rateRetries += 1;
          await sleep(wait);
          spent += wait;
          continue;
        }
        if (isServerOrTimeout(err) && serverRetries < SERVER_RETRIES) {
          const wait = waitMs(err, serverRetries, RETRY_BUDGET_MS - spent);
          if (wait <= 0) throw err;
          serverRetries += 1;
          await sleep(wait);
          spent += wait;
          continue;
        }
        if (err instanceof ModelOutputError && outputRetries < 1) {
          outputRetries += 1;
          continue;
        }
        throw err;
      }
    }
  } catch (err) {
    if (sawBilling || isQuotaOrBilling(err)) tripBreaker();
    throw err;
  }
}
