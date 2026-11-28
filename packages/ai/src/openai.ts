import OpenAI, { APIConnectionError, APIError } from "openai";
import type { ReviewerStatus } from "./types";

const REQUEST_TIMEOUT_MS = 20_000;
const BREAKER_MS = 5 * 60 * 1000;

let client: OpenAI | undefined;
let breakerOpenUntil = 0;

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

export function requestOptions(): { timeout: number; maxRetries: number } {
  return { timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 };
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

function isTransient(err: unknown): boolean {
  if (err instanceof ModelOutputError || err instanceof APIConnectionError) return true;
  if (err instanceof APIError) {
    const status = err.status ?? 0;
    return status === 408 || status === 409 || status === 429 || status >= 500;
  }
  if (err instanceof Error) {
    const message = err.message.toLowerCase();
    return message.includes("timeout") || message.includes("econnreset") || message.includes("fetch failed");
  }
  return false;
}

/**
 * One attempt, then a single retry for quota/billing and transient failures.
 * Quota or billing on either failed attempt opens the 5-minute breaker.
 */
export async function callOpenAi<T>(op: () => Promise<T>): Promise<T> {
  let sawBilling = false;
  const attempt = async (): Promise<T> => {
    try {
      return await op();
    } catch (err) {
      if (isQuotaOrBilling(err)) sawBilling = true;
      throw err;
    }
  };

  try {
    return await attempt();
  } catch (err) {
    if (!isQuotaOrBilling(err) && !isTransient(err)) {
      if (sawBilling) tripBreaker();
      throw err;
    }
    try {
      return await attempt();
    } catch (err2) {
      if (sawBilling || isQuotaOrBilling(err2)) tripBreaker();
      throw err2;
    }
  }
}
