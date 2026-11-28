import { randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { db, eq, and, gt, sessions, users, type User } from "@halfbuilt/db";
import { SESSION_COOKIE } from "@halfbuilt/shared";
import { env } from "../env";
import { HttpError, unauthenticated } from "./http";

const SESSION_DAYS = 30;

/** Create a session row and set the signed `hb_session` cookie (first-party on the web host via the /api proxy). */
export async function startSession(res: Response, userId: string): Promise<void> {
  const id = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ id, userId, expiresAt });
  res.cookie(SESSION_COOKIE, id, {
    signed: true,
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(req: Request, res: Response): Promise<void> {
  const id = req.signedCookies?.[SESSION_COOKIE];
  if (typeof id === "string") await db.delete(sessions).where(eq(sessions.id, id));
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export async function getSessionUser(req: Request): Promise<User | null> {
  const id = req.signedCookies?.[SESSION_COOKIE];
  if (typeof id !== "string") return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

/** Loads the session user into res.locals.user (null if none). */
export async function loadUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.locals.user = await getSessionUser(req);
  next();
}

/** Route guard: 401 UNAUTHENTICATED without a session. */
export async function requireUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = res.locals.user ?? (await getSessionUser(req));
  if (!user) throw unauthenticated();
  res.locals.user = user;
  next();
}

/** Route guard: 403 VERIFY_REQUIRED unless the user proved their GitHub login via OAuth. */
export async function requireVerified(req: Request, res: Response, next: NextFunction): Promise<void> {
  await requireUser(req, res, () => {});
  const user = res.locals.user as User;
  if (!user.verifiedAt) {
    const returnTo = typeof req.headers["x-return-to"] === "string" ? req.headers["x-return-to"] : "/me";
    throw new HttpError(403, "VERIFY_REQUIRED", "Prove this node is you: sign in with GitHub to stake", {
      verifyUrl: `/auth/github?returnTo=${encodeURIComponent(returnTo)}`,
    });
  }
  next();
}

/** The session user set by requireUser/requireVerified. */
export function currentUser(res: Response): User {
  const user = res.locals.user as User | null | undefined;
  if (!user) throw unauthenticated();
  return user;
}

/** The session user if any (after loadUser). */
export function optionalUser(res: Response): User | null {
  return (res.locals.user as User | null | undefined) ?? null;
}
