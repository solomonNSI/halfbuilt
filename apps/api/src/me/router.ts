import { Router } from "express";
import { and, db, desc, eq, or, inArray, projects, sql, stakes } from "@halfbuilt/db";
import { MeResponse } from "@halfbuilt/shared";
import { getTwinsForUser } from "../graph/twins";
import { send } from "../lib/http";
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
  });
});
