import { Router } from "express";
import { and, db, eq, inArray, not, projects, stakes, users, type Project, type User } from "@halfbuilt/db";
import {
  CreateUnpushedProjectRequest,
  CreateUnpushedProjectResponse,
  PLAN_PERKS,
  PatchProjectRequest,
  PatchProjectResponse,
  ProjectDetailResponse,
  Uuid,
} from "@halfbuilt/shared";
import { linkUserProjects, reviewAndLinkUser } from "../graph/pipeline";
import { getTwinsForProject } from "../graph/twins";
import { badRequest, conflict, forbidden, notFound, parse, send } from "../lib/http";
import { projectSummariesByIds, toProjectReport, toUserPublic } from "../lib/serialize";
import { currentUser, optionalUser, requireUser } from "../lib/session";

const REPORT_STAKE_STATUSES = ["active", "shipped", "refunded", "missed"] as const;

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

async function summaryFor(id: string) {
  const summaries = await projectSummariesByIds([id]);
  const summary = summaries[0];
  if (!summary) throw notFound("Project");
  return summary;
}

async function selectedCount(userId: string): Promise<number> {
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.userId, userId),
        eq(projects.selected, true),
        not(inArray(projects.scanStatus, ["skipped", "failed"])),
      ),
    );
  return rows.length;
}

async function viewerHasReportStake(userId: string, projectId: string): Promise<boolean> {
  const rows = await db
    .select({ id: stakes.id })
    .from(stakes)
    .where(
      and(eq(stakes.projectId, projectId), eq(stakes.userId, userId), inArray(stakes.status, [...REPORT_STAKE_STATUSES])),
    )
    .limit(1);
  return Boolean(rows[0]);
}

export const projectsRouter = Router();

projectsRouter.get("/:id", async (req, res) => {
  const id = parse(Uuid, routeId(req.params.id));
  const { project, owner } = await loadProject(id);
  const viewer = optionalUser(res);
  const report =
    viewer && (await viewerHasReportStake(viewer.id, id)) ? toProjectReport(project) : null;
  send(res, ProjectDetailResponse, {
    project: await summaryFor(id),
    owner: toUserPublic(owner),
    twins: await getTwinsForProject(id),
    report,
  });
});

projectsRouter.patch("/:id", requireUser, async (req, res) => {
  const id = parse(Uuid, routeId(req.params.id));
  const body = parse(PatchProjectRequest, req.body);
  const user = currentUser(res);
  const { project } = await loadProject(id);
  if (project.userId !== user.id) throw forbidden("Only the owner can edit this project");
  const slotCap = PLAN_PERKS[user.plan].graphSlots;
  if (body.selected === true && !project.selected && (await selectedCount(user.id)) >= slotCap) {
    throw conflict(`You can put ${slotCap} projects on the graph. Pro raises that.`);
  }
  await db
    .update(projects)
    .set({
      ...(body.selected !== undefined ? { selected: body.selected } : {}),
      ...(body.confession !== undefined ? { confession: body.confession } : {}),
      ...(body.whatWorks !== undefined ? { whatWorks: body.whatWorks } : {}),
    })
    .where(eq(projects.id, id));
  const selectionChanged = body.selected !== undefined && body.selected !== project.selected;
  const textChanged =
    (body.confession !== undefined && body.confession !== project.confession) ||
    (body.whatWorks !== undefined && body.whatWorks !== project.whatWorks);
  const selectedAfter = body.selected !== undefined ? body.selected : project.selected;
  if (selectionChanged || (textChanged && selectedAfter)) {
    void linkUserProjects(user.id).catch((err: unknown) => {
      console.error("relink after project edit failed", err instanceof Error ? err.message : err);
    });
  }
  send(res, PatchProjectResponse, await summaryFor(id));
});

projectsRouter.post("/", requireUser, async (req, res) => {
  const body = parse(CreateUnpushedProjectRequest, req.body);
  const user = currentUser(res);
  const selected = (await selectedCount(user.id)) < PLAN_PERKS[user.plan].graphSlots;
  const inserted = await db
    .insert(projects)
    .values({
      userId: user.id,
      source: "unpushed",
      repoFullName: null,
      title: body.title,
      description: body.description,
      readmeText: body.description,
      scanStatus: "pending",
      selected,
    })
    .returning({ id: projects.id });
  const created = inserted[0];
  if (!created) throw new Error("Failed to add project");
  void reviewAndLinkUser(user.id, () => {}).catch((err: unknown) => {
    console.error("unpushed review failed", err instanceof Error ? err.message : err);
  });
  send(res, CreateUnpushedProjectResponse, await summaryFor(created.id));
});
