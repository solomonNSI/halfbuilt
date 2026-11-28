import { Router } from "express";
import {
  and,
  asc,
  db,
  desc,
  eq,
  inArray,
  meetupMessages,
  meetups,
  or,
  projects,
  users,
  type Meetup as MeetupRow,
  type Project,
  type User,
} from "@halfbuilt/db";
import { meetupPrompt, reportModel, type MeetupSide } from "@halfbuilt/ai";
import {
  CreateMeetupRequest,
  PLAN_PERKS,
  chatMessageLimit,
  planCovers,
  MeetupResponse,
  MeetupsResponse,
  ProgressMeetupRequest,
  RespondMeetupRequest,
  SendMeetupMessageRequest,
  Uuid,
  type Meetup,
  type MeetupStatus,
} from "@halfbuilt/shared";
import { recordEvent } from "../lib/events";
import { badRequest, conflict, forbidden, notFound, parse, send } from "../lib/http";
import { projectSummariesByIds, toUserPublic } from "../lib/serialize";
import { currentUser, requireUser } from "../lib/session";

const OPEN_STATUSES = ["requested", "accepted", "met", "building"] as const satisfies readonly MeetupStatus[];

export const meetupsRouter = Router();

meetupsRouter.get("/", requireUser, async (_req, res) => {
  const user = currentUser(res);
  const rows = await db
    .select()
    .from(meetups)
    .where(or(eq(meetups.fromUserId, user.id), eq(meetups.toUserId, user.id)))
    .orderBy(desc(meetups.createdAt), desc(meetups.id));
  send(res, MeetupsResponse, { meetups: await toMeetups(user.id, rows) });
});

meetupsRouter.post("/", requireUser, async (req, res) => {
  const body = parse(CreateMeetupRequest, req.body);
  const user = currentUser(res);
  const [mine, theirs] = await Promise.all([loadProject(body.myProjectId), loadProject(body.theirProjectId)]);
  if (mine.project.userId !== user.id) throw forbidden("Only your own project can start a meetup");
  if (theirs.owner.id === user.id) throw badRequest("Pick a project from someone else");
  if (!theirs.owner.joinedAt) {
    throw conflict(`@${theirs.owner.githubLogin} hasn't joined Halfbuilt yet — find them in the room`);
  }

  if (!planCovers(user.plan, "pro")) throw forbidden("Pro is what lets you message people");

  const existing = await findOpenMeetup(user.id, theirs.owner.id);
  if (existing) {
    send(res, MeetupResponse, { meetup: await toMeetup(user.id, existing) });
    return;
  }

  const started = await db
    .select({ id: meetups.id })
    .from(meetups)
    .where(and(eq(meetups.fromUserId, user.id), inArray(meetups.status, [...OPEN_STATUSES])));
  const contactCap = PLAN_PERKS[user.plan].contacts;
  if (started.length >= contactCap) {
    throw conflict(`You can message ${contactCap} people on this plan. Pro raises that.`);
  }

  const openerModel = planCovers(user.plan, "pro") ? reportModel() : undefined;
  const prompt = await meetupPrompt(
    toSide(mine.project, mine.owner.githubLogin),
    toSide(theirs.project, theirs.owner.githubLogin),
    openerModel,
  );
  const inserted = await db
    .insert(meetups)
    .values({
      fromUserId: user.id,
      toUserId: theirs.owner.id,
      fromProjectId: mine.project.id,
      toProjectId: theirs.project.id,
      status: "requested",
      prompt: prompt.prompt,
      promptSource: prompt.source,
    })
    .returning();
  const created = inserted[0];
  if (!created) throw new Error("Failed to create meetup");
  await recordEvent("meetup_requested", created.fromUserId, { projectId: created.fromProjectId, meetupId: created.id });
  send(res, MeetupResponse, { meetup: await toMeetup(user.id, created) });
});

meetupsRouter.post("/:id/respond", requireUser, async (req, res) => {
  const id = parse(Uuid, routeId(req.params.id));
  const body = parse(RespondMeetupRequest, req.body);
  const user = currentUser(res);
  const row = await loadMeetup(id);
  if (row.toUserId !== user.id) throw forbidden("Only the other builder can accept or decline");
  if (body.action === "accept" && !planCovers(user.plan, "pro")) throw forbidden("Pro is what lets you message people");
  if (row.status !== "requested") throw conflict("This meetup isn't waiting for an answer");

  const now = new Date();
  const updated = await db
    .update(meetups)
    .set(body.action === "accept" ? { status: "accepted", acceptedAt: now } : { status: "declined" })
    .where(and(eq(meetups.id, id), eq(meetups.status, "requested")))
    .returning();
  const saved = updated[0];
  if (!saved) throw conflict("This meetup isn't waiting for an answer");
  if (body.action === "accept") {
    await recordEvent("meetup_accepted", saved.fromUserId, { projectId: saved.fromProjectId, meetupId: saved.id });
  }
  send(res, MeetupResponse, { meetup: await toMeetup(user.id, saved) });
});

meetupsRouter.post("/:id/progress", requireUser, async (req, res) => {
  const id = parse(Uuid, routeId(req.params.id));
  const body = parse(ProgressMeetupRequest, req.body);
  const user = currentUser(res);
  const row = await loadMeetup(id);
  if (row.fromUserId !== user.id && row.toUserId !== user.id) {
    throw forbidden("Only the two builders can update this meetup");
  }
  const saved = await advanceMeetup(row, body.status);
  send(res, MeetupResponse, { meetup: await toMeetup(user.id, saved) });
});

meetupsRouter.post("/:id/messages", requireUser, async (req, res) => {
  const id = parse(Uuid, routeId(req.params.id));
  const body = parse(SendMeetupMessageRequest, req.body);
  const text = body.body.trim();
  if (!text) throw badRequest("Write a short line");
  const user = currentUser(res);
  if (!planCovers(user.plan, "pro")) throw forbidden("Pro is what lets you message people");
  const row = await loadMeetup(id);
  if (row.fromUserId !== user.id && row.toUserId !== user.id) {
    throw forbidden("Only the two builders can write here");
  }
  if (row.status === "declined") throw conflict("This meetup is closed");

  const people = await db
    .select({ plan: users.plan })
    .from(users)
    .where(inArray(users.id, [row.fromUserId, row.toUserId]));
  const cap = chatMessageLimit(people[0]?.plan ?? "free", people[1]?.plan ?? "free");
  const prior = await db
    .select({ id: meetupMessages.id })
    .from(meetupMessages)
    .where(eq(meetupMessages.meetupId, id));
  if (prior.length >= cap) {
    throw conflict(cap > PLAN_PERKS.free.messages ? "This chat is full." : "This chat stays short — eight lines is the cap");
  }

  await db.insert(meetupMessages).values({ meetupId: id, userId: user.id, body: text });
  send(res, MeetupResponse, { meetup: await toMeetup(user.id, row) });
});

function routeId(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  throw badRequest("Missing id");
}

async function loadProject(id: string): Promise<{ project: Project; owner: User }> {
  const rows = await db
    .select({ project: projects, owner: users })
    .from(projects)
    .innerJoin(users, eq(users.id, projects.userId))
    .where(eq(projects.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) throw notFound("Project");
  return row;
}

async function loadMeetup(id: string): Promise<MeetupRow> {
  const rows = await db.select().from(meetups).where(eq(meetups.id, id)).limit(1);
  const row = rows[0];
  if (!row) throw notFound("Meetup");
  return row;
}

async function findOpenMeetup(aUserId: string, bUserId: string): Promise<MeetupRow | undefined> {
  const rows = await db
    .select()
    .from(meetups)
    .where(
      and(
        inArray(meetups.status, [...OPEN_STATUSES]),
        or(
          and(eq(meetups.fromUserId, aUserId), eq(meetups.toUserId, bUserId)),
          and(eq(meetups.fromUserId, bUserId), eq(meetups.toUserId, aUserId)),
        ),
      ),
    )
    .orderBy(desc(meetups.createdAt))
    .limit(1);
  return rows[0];
}

async function advanceMeetup(row: MeetupRow, next: "met" | "building"): Promise<MeetupRow> {
  if (row.status === next) return row;

  if (next === "met") {
    if (row.status !== "accepted") throw conflict(progressConflict(row.status, next));
    const updated = await db
      .update(meetups)
      .set({ status: "met", metAt: new Date() })
      .where(and(eq(meetups.id, row.id), eq(meetups.status, "accepted")))
      .returning();
    return updated[0] ?? reloadOrConflict(row.id, next);
  }

  if (row.status !== "accepted" && row.status !== "met") throw conflict(progressConflict(row.status, next));
  const now = new Date();
  const updated = await db
    .update(meetups)
    .set({ status: "building", buildingAt: now, metAt: row.metAt ?? now })
    .where(and(eq(meetups.id, row.id), inArray(meetups.status, ["accepted", "met"])))
    .returning();
  const saved = updated[0];
  if (!saved) return reloadOrConflict(row.id, next);
  await recordEvent("building_together", saved.fromUserId, { projectId: saved.fromProjectId, meetupId: saved.id });
  return saved;
}

async function reloadOrConflict(id: string, next: "met" | "building"): Promise<MeetupRow> {
  const fresh = await loadMeetup(id);
  if (fresh.status === next) return fresh;
  throw conflict(progressConflict(fresh.status, next));
}

function progressConflict(from: MeetupStatus, next: "met" | "building"): string {
  switch (from) {
    case "requested":
      return next === "met" ? "Accept the meetup before marking that you met" : "Accept the meetup before building together";
    case "declined":
      return "This meetup was declined";
    case "accepted":
      return "That meetup can't move there yet";
    case "met":
      return "You're already past meeting — mark that you're building together";
    case "building":
      return "You're already building together";
    default: {
      const neverStatus: never = from;
      return `Can't move a ${String(neverStatus)} meetup to ${next}`;
    }
  }
}

function toSide(project: Project, login: string): MeetupSide {
  return {
    login,
    title: project.title,
    purpose: project.purpose,
    whatWorks: project.whatWorks,
    stoppedAt: project.confession,
    tags: project.tags,
    stack: project.stack,
  };
}

async function toMeetup(viewerId: string, row: MeetupRow): Promise<Meetup> {
  const [meetup] = await toMeetups(viewerId, [row]);
  if (!meetup) throw notFound("Meetup");
  return meetup;
}

async function toMeetups(viewerId: string, rows: MeetupRow[]): Promise<Meetup[]> {
  if (rows.length === 0) return [];
  const userIds = unique(rows.flatMap((row) => [row.fromUserId, row.toUserId]));
  const projectIds = unique(rows.flatMap((row) => [row.fromProjectId, row.toProjectId]));
  const [userRows, summaries] = await Promise.all([
    db.select().from(users).where(inArray(users.id, userIds)),
    projectSummariesByIds(projectIds),
  ]);
  const usersById = new Map(userRows.map((user) => [user.id, toUserPublic(user)]));
  const projectsById = new Map(summaries.map((summary) => [summary.id, summary]));
  const messageRows = await db
    .select()
    .from(meetupMessages)
    .where(inArray(meetupMessages.meetupId, rows.map((row) => row.id)))
    .orderBy(asc(meetupMessages.createdAt), asc(meetupMessages.id));
  const messagesByMeetup = new Map<string, Meetup["messages"]>();
  for (const message of messageRows) {
    const list = messagesByMeetup.get(message.meetupId) ?? [];
    list.push({
      id: message.id,
      userId: message.userId,
      login: usersById.get(message.userId)?.login ?? "someone",
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    });
    messagesByMeetup.set(message.meetupId, list);
  }
  const out: Meetup[] = [];
  for (const row of rows) {
    const fromUser = usersById.get(row.fromUserId);
    const toUser = usersById.get(row.toUserId);
    const fromProject = projectsById.get(row.fromProjectId);
    const toProject = projectsById.get(row.toProjectId);
    if (!fromUser || !toUser || !fromProject || !toProject) continue;
    out.push({
      id: row.id,
      status: row.status,
      direction: row.toUserId === viewerId ? "incoming" : "outgoing",
      fromUser,
      toUser,
      fromProject,
      toProject,
      prompt: row.prompt,
      messages: messagesByMeetup.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
      metAt: row.metAt ? row.metAt.toISOString() : null,
    });
  }
  return out;
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}
