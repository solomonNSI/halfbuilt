import { Router } from "express";
import { and, db, desc, eq, or, inArray, projects, sql, stakes, users, venues } from "@halfbuilt/db";
import {
  ConnectChatgptRequest,
  ConnectChatgptResponse,
  CreateVenueRequest,
  MeResponse,
  Uuid,
  VenuesResponse,
  planCovers,
} from "@halfbuilt/shared";
import { getTwinsForUser } from "../graph/twins";
import { badRequest, forbidden, notFound, parse, send } from "../lib/http";
import { projectSummariesByIds, toStakeSummary, toUserPublic } from "../lib/serialize";
import { currentUser, requireUser } from "../lib/session";
import { latestScanJob, toScanStatus } from "../scan/runner";

// Twins come from ../graph/twins.
export const meRouter = Router();

meRouter.get("/", requireUser, async (_req, res) => {
  const user = currentUser(res);
  const scan = await latestScanJob(user.id);
  const projectRows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.userId, user.id),
        or(inArray(projects.scanStatus, ["reviewed", "skipped"]), eq(projects.source, "unpushed")),
      ),
    )
    .orderBy(desc(projects.selected), sql`${projects.halfbuiltScore} DESC NULLS LAST`);
  const stakeRows = await db
    .select()
    .from(stakes)
    .where(eq(stakes.userId, user.id))
    .orderBy(desc(stakes.createdAt));
  send(res, MeResponse, {
    user: toUserPublic(user),
    scan: scan ? toScanStatus(scan) : null,
    projects: await projectSummariesByIds(projectRows.map((row) => row.id)),
    twins: await getTwinsForUser(user.id),
    stakes: stakeRows.map(toStakeSummary),
    venues: await listVenues(user.id),
    chatgptUrl: user.chatgptUrl,
  });
});

meRouter.post("/venues", requireUser, async (req, res) => {
  const body = parse(CreateVenueRequest, req.body);
  const user = currentUser(res);
  const name = body.name.trim();
  if (!name) throw badRequest("Name the place");
  if (body.presence === "here") {
    await db.update(venues).set({ presence: "been" }).where(and(eq(venues.userId, user.id), eq(venues.presence, "here")));
  }
  await db.insert(venues).values({ userId: user.id, name, presence: body.presence });
  send(res, VenuesResponse, { venues: await listVenues(user.id) });
});

meRouter.delete("/venues/:id", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = parse(Uuid, routeId(req.params.id));
  const removed = await db
    .delete(venues)
    .where(and(eq(venues.id, id), eq(venues.userId, user.id)))
    .returning({ id: venues.id });
  if (removed.length === 0) throw notFound("Venue");
  send(res, VenuesResponse, { venues: await listVenues(user.id) });
});

meRouter.post("/chatgpt", requireUser, async (req, res) => {
  const body = parse(ConnectChatgptRequest, req.body);
  const user = currentUser(res);
  if (!planCovers(user.plan, "elite")) throw forbidden("Elite connects ChatGPT");
  if (body.url && !isChatgptShare(body.url)) throw badRequest("Use a chatgpt.com share link");
  await db.update(users).set({ chatgptUrl: body.url }).where(eq(users.id, user.id));
  send(res, ConnectChatgptResponse, { chatgptUrl: body.url });
});

async function listVenues(userId: string) {
  const rows = await db.select().from(venues).where(eq(venues.userId, userId)).orderBy(desc(venues.createdAt));
  const here = rows.filter((row) => row.presence === "here");
  const been = rows.filter((row) => row.presence === "been");
  return [...here, ...been].map((row) => ({
    id: row.id,
    name: row.name,
    presence: row.presence,
    createdAt: row.createdAt.toISOString(),
  }));
}

function isChatgptShare(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "chat.openai.com";
  } catch {
    return false;
  }
}

function routeId(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  throw badRequest("Missing id");
}
