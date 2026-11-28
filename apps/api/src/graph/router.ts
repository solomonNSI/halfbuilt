import { Router } from "express";
import {
  and,
  asc,
  db,
  desc,
  edges,
  eq,
  events,
  gt,
  inArray,
  meetups,
  or,
  projects,
  sql,
  stakes,
  users,
  type Meetup as MeetupRow,
  type Project,
  type Stake,
  type User,
} from "@halfbuilt/db";
import {
  GraphQuery,
  GraphResponse,
  RoomCountResponse,
  WallQuery,
  WallResponse,
  type EventKind,
  type GraphLink,
  type GraphNode,
  type GraphResponse as GraphPayload,
  type ProjectSummary,
  type SpotlightItem,
  type WallResponse as WallPayload,
  type WallStats,
} from "@halfbuilt/shared";
import { parse, send } from "../lib/http";
import { projectSummariesByIds, toStakeSummary, toUserPublic } from "../lib/serialize";
import { twinLabelsForProjects } from "./twins";

const GRAPH_CACHE_MS = 3_000;

type GraphCache = { expiresAt: number; payload: GraphPayload };

let graphCache: GraphCache | null = null;
let graphInflight: Promise<GraphPayload> | null = null;

export const graphRouter = Router();

graphRouter.get("/room", async (_req, res) => {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  send(res, RoomCountResponse, { users: asInt(row?.n) });
});

graphRouter.get("/graph", async (req, res) => {
  // `focus` is a client hint for which node to center. The payload is the full graph.
  parse(GraphQuery, { focus: optionalQuery(req.query.focus) });
  send(res, GraphResponse, await cachedGraph());
});

graphRouter.get("/wall", async (req, res) => {
  const query = parse(WallQuery, { since: optionalQuery(req.query.since) });
  send(res, WallResponse, await loadWall(query.since));
});

function optionalQuery(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function cachedGraph(): Promise<GraphPayload> {
  const now = Date.now();
  if (graphCache && graphCache.expiresAt > now) return graphCache.payload;
  if (!graphInflight) {
    graphInflight = buildGraph()
      .then((payload) => {
        const parsed = GraphResponse.parse(payload);
        graphCache = { expiresAt: Date.now() + GRAPH_CACHE_MS, payload: parsed };
        return parsed;
      })
      .finally(() => {
        graphInflight = null;
      });
  }
  return graphInflight;
}

async function buildGraph(): Promise<GraphPayload> {
  const stats = await loadWallStats();
  const rows = await db
    .select({ project: projects, owner: users })
    .from(projects)
    .innerJoin(users, eq(users.id, projects.userId))
    .where(and(eq(projects.selected, true), eq(projects.scanStatus, "reviewed")));

  if (rows.length === 0) return { nodes: [], links: [], stats };

  const projectIds = rows.map((row) => row.project.id);
  const included = new Set(projectIds);
  const edgeRows = await db
    .select()
    .from(edges)
    .where(or(inArray(edges.aProjectId, projectIds), inArray(edges.bProjectId, projectIds)));

  const bestEdges = new Map<string, (typeof edgeRows)[number]>();
  for (const edge of edgeRows) {
    if (!included.has(edge.aProjectId) || !included.has(edge.bProjectId)) continue;
    const key = [edge.aProjectId, edge.bProjectId].sort().join(":");
    const prev = bestEdges.get(key);
    if (!prev || edge.score > prev.score) bestEdges.set(key, edge);
  }

  const degree = new Map<string, number>();
  const twinLinks: GraphLink[] = [];
  for (const edge of bestEdges.values()) {
    degree.set(edge.aProjectId, (degree.get(edge.aProjectId) ?? 0) + 1);
    degree.set(edge.bProjectId, (degree.get(edge.bProjectId) ?? 0) + 1);
    twinLinks.push({
      id: edge.id,
      source: `p:${edge.aProjectId}`,
      target: `p:${edge.bProjectId}`,
      kind: edge.kind,
      label: edge.label,
    });
  }

  const stakeRows = await db
    .select()
    .from(stakes)
    .where(inArray(stakes.projectId, projectIds))
    .orderBy(desc(stakes.createdAt));
  const latestStake = new Map<string, Stake>();
  for (const stake of stakeRows) {
    if (!latestStake.has(stake.projectId)) latestStake.set(stake.projectId, stake);
  }

  const byUser = new Map<string, { owner: User; projects: Project[] }>();
  for (const row of rows) {
    const bucket = byUser.get(row.owner.id);
    if (bucket) bucket.projects.push(row.project);
    else byUser.set(row.owner.id, { owner: row.owner, projects: [row.project] });
  }

  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [...twinLinks];
  const groups = [...byUser.values()].sort((a, b) => a.owner.githubLogin.localeCompare(b.owner.githubLogin));
  for (const group of groups) {
    nodes.push(userNode(group.owner));
    const ordered = [...group.projects].sort(
      (a, b) => (b.halfbuiltScore ?? -1) - (a.halfbuiltScore ?? -1) || a.id.localeCompare(b.id),
    );
    for (const project of ordered) {
      const latest = latestStake.get(project.id);
      const revivingStake = latest?.status === "active" ? latest : null;
      nodes.push({
        id: `p:${project.id}`,
        kind: "project",
        label: project.title,
        userId: project.userId,
        projectId: project.id,
        avatarUrl: null,
        stage: project.stage,
        oneLiner: project.oneLiner,
        isSeed: group.owner.isSeed,
        reviving: revivingStake !== null,
        deadlineAt: revivingStake ? revivingStake.deadlineAt.toISOString() : null,
        val: 2 + (degree.get(project.id) ?? 0),
      });
      links.push({
        id: `owns:${project.id}`,
        source: `u:${group.owner.id}`,
        target: `p:${project.id}`,
        kind: "owns",
        label: null,
      });
    }
  }

  return { nodes, links, stats };
}

function userNode(owner: User): GraphNode {
  return {
    id: `u:${owner.id}`,
    kind: "user",
    label: owner.githubLogin,
    userId: owner.id,
    projectId: null,
    avatarUrl: owner.avatarUrl,
    stage: null,
    oneLiner: null,
    isSeed: owner.isSeed,
    reviving: false,
    deadlineAt: null,
    val: 4,
  };
}

async function loadWall(since: string | undefined): Promise<WallPayload> {
  const stats = await loadWallStats();
  const eventRows = since
    ? await db
        .select()
        .from(events)
        .where(gt(events.createdAt, new Date(since)))
        .orderBy(desc(events.createdAt))
        .limit(30)
    : await db.select().from(events).orderBy(desc(events.createdAt)).limit(30);

  const meetupIds = unique(eventRows.flatMap((event) => (event.meetupId ? [event.meetupId] : [])));
  const meetupRows = meetupIds.length === 0 ? [] : await db.select().from(meetups).where(inArray(meetups.id, meetupIds));
  const meetupsById = new Map(meetupRows.map((meetup) => [meetup.id, meetup]));

  const userIds = unique([
    ...eventRows.map((event) => event.userId),
    ...meetupRows.flatMap((meetup) => [meetup.fromUserId, meetup.toUserId]),
  ]);
  const stakeIds = unique(eventRows.flatMap((event) => (event.stakeId ? [event.stakeId] : [])));
  const userRows = userIds.length === 0 ? [] : await db.select().from(users).where(inArray(users.id, userIds));
  const usersById = new Map(userRows.map((user) => [user.id, user]));
  const eventStakes = stakeIds.length === 0 ? [] : await db.select().from(stakes).where(inArray(stakes.id, stakeIds));
  const stakesById = new Map(eventStakes.map((stake) => [stake.id, stake]));

  const needsTop = unique(
    eventRows
      .filter((event) => !event.projectId && (event.kind === "join" || event.kind === "scan_done"))
      .map((event) => event.userId),
  );
  const topByUser = await topSelectedProjectByUser(needsTop);

  const projectIds = unique([
    ...eventRows.flatMap((event) => {
      const projectId = resolveProjectId(event, stakesById, topByUser);
      return projectId ? [projectId] : [];
    }),
    ...meetupRows.flatMap((meetup) => [meetup.fromProjectId, meetup.toProjectId]),
  ]);
  const summaries = await projectSummariesByIds(projectIds);
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary]));
  const labels = await twinLabelsForProjects(projectIds);

  const spotlight: SpotlightItem[] = [];
  for (const event of eventRows) {
    const user = usersById.get(event.userId);
    if (!user) continue;
    const meetupRow = event.meetupId ? (meetupsById.get(event.meetupId) ?? null) : null;
    const fromSide = meetupSideOf(event.kind, meetupRow, usersById, summaryById);
    const projectId = fromSide?.project.id ?? resolveProjectId(event, stakesById, topByUser);
    const project = projectId ? (summaryById.get(projectId) ?? null) : null;
    const shownProjectId = project?.id ?? null;
    const stake = event.stakeId ? (stakesById.get(event.stakeId) ?? null) : null;
    const shownUser = fromSide?.user ?? user;
    spotlight.push({
      eventId: event.id,
      kind: event.kind,
      at: event.createdAt.toISOString(),
      user: toUserPublic(shownUser),
      project,
      twinLabels: shownProjectId ? (labels.get(shownProjectId) ?? []) : [],
      stake: stake ? toStakeSummary(stake) : null,
      meetup: spotlightMeetup(event.kind, meetupRow, usersById, summaryById),
    });
  }

  const active = await db
    .select()
    .from(stakes)
    .where(eq(stakes.status, "active"))
    .orderBy(asc(stakes.deadlineAt), asc(stakes.createdAt));
  const revivingProjectIds = unique(active.map((stake) => stake.projectId));
  const revivingUserIds = unique(active.map((stake) => stake.userId));
  const revivingSummaries = await projectSummariesByIds(revivingProjectIds);
  const revivingSummaryById = new Map(revivingSummaries.map((summary) => [summary.id, summary]));
  const revivingUserRows =
    revivingUserIds.length === 0 ? [] : await db.select().from(users).where(inArray(users.id, revivingUserIds));
  const revivingUserById = new Map(revivingUserRows.map((user) => [user.id, user]));

  const reviving: WallPayload["reviving"] = [];
  for (const stake of active) {
    const project = revivingSummaryById.get(stake.projectId);
    const user = revivingUserById.get(stake.userId);
    if (!project || !user) continue;
    reviving.push({ stake: toStakeSummary(stake), project, user: toUserPublic(user) });
  }

  return { stats, spotlight, reviving };
}

function meetupSideOf(
  kind: EventKind,
  meetup: MeetupRow | null,
  usersById: Map<string, User>,
  summaryById: Map<string, ProjectSummary>,
): { user: User; project: ProjectSummary } | null {
  if (!isMeetupKind(kind) || !meetup) return null;
  const user = usersById.get(meetup.fromUserId);
  const project = summaryById.get(meetup.fromProjectId);
  if (!user || !project) return null;
  return { user, project };
}

function spotlightMeetup(
  kind: EventKind,
  meetup: MeetupRow | null,
  usersById: Map<string, User>,
  summaryById: Map<string, ProjectSummary>,
): SpotlightItem["meetup"] {
  if (!isMeetupKind(kind) || !meetup) return null;
  const partner = usersById.get(meetup.toUserId);
  const partnerProject = summaryById.get(meetup.toProjectId);
  if (!partner || !partnerProject) return null;
  return {
    partner: toUserPublic(partner),
    partnerProject,
    prompt: meetup.prompt,
    status: meetup.status,
  };
}

function isMeetupKind(kind: EventKind): boolean {
  switch (kind) {
    case "meetup_requested":
    case "meetup_accepted":
    case "building_together":
      return true;
    case "join":
    case "scan_done":
    case "stake_active":
    case "shipped":
    case "refunded":
    case "missed":
      return false;
    default: {
      const neverKind: never = kind;
      return neverKind;
    }
  }
}

function resolveProjectId(
  event: { kind: EventKind; projectId: string | null; userId: string; stakeId: string | null },
  stakesById: Map<string, { projectId: string }>,
  topByUser: Map<string, string>,
): string | null {
  if (event.projectId) return event.projectId;
  const stakeProjectId = event.stakeId ? (stakesById.get(event.stakeId)?.projectId ?? null) : null;
  if (stakeProjectId) return stakeProjectId;
  switch (event.kind) {
    case "join":
    case "scan_done":
      return topByUser.get(event.userId) ?? null;
    case "stake_active":
    case "shipped":
    case "refunded":
    case "missed":
    case "meetup_requested":
    case "meetup_accepted":
    case "building_together":
      return null;
    default: {
      const neverKind: never = event.kind;
      return neverKind;
    }
  }
}

async function topSelectedProjectByUser(userIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (userIds.length === 0) return out;
  const rows = await db
    .select({ id: projects.id, userId: projects.userId, score: projects.halfbuiltScore })
    .from(projects)
    .where(
      and(inArray(projects.userId, userIds), eq(projects.selected, true), eq(projects.scanStatus, "reviewed")),
    );
  const best = new Map<string, { id: string; score: number }>();
  for (const row of rows) {
    const score = row.score ?? -1;
    const prev = best.get(row.userId);
    if (!prev || score > prev.score) best.set(row.userId, { id: row.id, score });
  }
  for (const [userId, winner] of best) out.set(userId, winner.id);
  return out;
}

async function loadWallStats(): Promise<WallStats> {
  const builders = await db
    .selectDistinct({ id: users.id, isSeed: users.isSeed })
    .from(users)
    .innerJoin(projects, eq(projects.userId, users.id))
    .where(eq(projects.scanStatus, "reviewed"));

  let realBuilders = 0;
  let seedBuilders = 0;
  for (const builder of builders) {
    if (builder.isSeed) seedBuilders += 1;
    else realBuilders += 1;
  }

  const [projectCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(projects)
    .where(and(eq(projects.selected, true), eq(projects.scanStatus, "reviewed")));

  const stakeRows = await db
    .select({
      status: stakes.status,
      n: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${stakes.amountCents}), 0)::int`,
    })
    .from(stakes)
    .groupBy(stakes.status);

  let reviving = 0;
  let shipped = 0;
  let potCents = 0;
  for (const row of stakeRows) {
    const count = asInt(row.n);
    switch (row.status) {
      case "active":
        reviving = count;
        break;
      case "shipped":
      case "refunded":
        shipped += count;
        break;
      case "missed":
        potCents = asInt(row.cents);
        break;
      case "pending":
      case "failed":
        break;
      default: {
        const neverStatus: never = row.status;
        void neverStatus;
        break;
      }
    }
  }

  const meetupCounts = await db
    .select({
      status: meetups.status,
      n: sql<number>`count(*)::int`,
    })
    .from(meetups)
    .groupBy(meetups.status);

  let metPairs = 0;
  let buildingTogether = 0;
  for (const row of meetupCounts) {
    const count = asInt(row.n);
    switch (row.status) {
      case "accepted":
      case "met":
        metPairs += count;
        break;
      case "building":
        metPairs += count;
        buildingTogether += count;
        break;
      case "requested":
      case "declined":
        break;
      default: {
        const neverStatus: never = row.status;
        void neverStatus;
        break;
      }
    }
  }

  return {
    realBuilders,
    seedBuilders,
    projects: asInt(projectCount?.n),
    reviving,
    shipped,
    potCents,
    meetups: metPairs,
    buildingTogether,
  };
}

function asInt(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}
