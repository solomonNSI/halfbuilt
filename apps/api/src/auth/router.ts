import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { Router } from "express";
import { and, db, eq, gt, sessions } from "@halfbuilt/db";
import { AuthGithubQuery, SESSION_COOKIE } from "@halfbuilt/shared";
import { env } from "../env";
import { upsertGithubUser } from "../github/users";
import { parse } from "../lib/http";
import { endSession, startSession } from "../lib/session";
import { enqueueFirstScan } from "../scan/runner";
import { exchangeGithubCode, fetchGithubIdentity } from "./oauth";

const OAUTH_COOKIE = "hb_oauth";
const OAUTH_MAX_AGE_MS = 10 * 60 * 1000;

function oauthCookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.isProd,
    path: "/",
  };
}

function safeReturnTo(value: string | undefined): string {
  if (!value || value.length > 512) return "/me";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/me";
  if (value.includes("\\") || value.includes("://")) return "/me";
  if (/[\u0000-\u001F\u007F]/.test(value)) return "/me";
  return value;
}

function readOauthCookie(req: Request): { state: string; returnTo: string } | null {
  const raw = req.signedCookies?.[OAUTH_COOKIE];
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as { state?: unknown; returnTo?: unknown };
    if (typeof record.state !== "string" || record.state.length === 0) return null;
    const returnTo = typeof record.returnTo === "string" ? record.returnTo : undefined;
    return { state: record.state, returnTo: safeReturnTo(returnTo) };
  } catch {
    return null;
  }
}

function failVerify(res: Response): void {
  if (!res.headersSent) res.redirect("/me?verify=failed");
}

/** Point the current valid session at `userId`, or start a new one. */
async function adoptSession(req: Request, res: Response, userId: string): Promise<void> {
  const sid = req.signedCookies?.[SESSION_COOKIE];
  if (typeof sid === "string") {
    const rows = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())))
      .limit(1);
    const row = rows[0];
    if (row) {
      if (row.userId !== userId) await db.update(sessions).set({ userId }).where(eq(sessions.id, sid));
      return;
    }
  }
  await startSession(res, userId);
}

export const authRouter = Router();

authRouter.get("/github", (req, res) => {
  const query = parse(AuthGithubQuery, req.query);
  const state = randomBytes(16).toString("base64url");
  const returnTo = safeReturnTo(query.returnTo);
  res.cookie(OAUTH_COOKIE, JSON.stringify({ state, returnTo }), {
    ...oauthCookieBase(),
    signed: true,
    maxAge: OAUTH_MAX_AGE_MS,
  });
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", env.githubOAuth.clientId);
  authorize.searchParams.set("redirect_uri", env.githubOAuth.callbackUrl);
  authorize.searchParams.set("state", state);
  res.redirect(authorize.toString());
});

authRouter.get("/github/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const pending = readOauthCookie(req);
  res.clearCookie(OAUTH_COOKIE, oauthCookieBase());
  if (!code || !state || !pending || pending.state !== state) {
    failVerify(res);
    return;
  }
  try {
    const token = await exchangeGithubCode(code);
    const identity = await fetchGithubIdentity(token);
    const user = await upsertGithubUser(identity, { verify: true });
    await adoptSession(req, res, user.id);
    await enqueueFirstScan(user.id);
    res.redirect(pending.returnTo);
  } catch (err) {
    console.error("github oauth callback failed", err instanceof Error ? err.message : "error");
    failVerify(res);
  }
});

authRouter.post("/logout", async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});
