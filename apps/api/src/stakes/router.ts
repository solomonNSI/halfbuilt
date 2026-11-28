import { Router } from "express";
import { and, db, eq, payments, projects, stakes, type Stake } from "@halfbuilt/db";
import {
  CreateStakeRequest,
  CreateStakeResponse,
  ShipStakeRequest,
  ShipStakeResponse,
  STAKE_AMOUNT_CENTS,
  StakeDetailResponse,
  Uuid,
} from "@halfbuilt/shared";
import { recordEvent } from "../lib/events";
import { conflict, HttpError, notFound, parse, send } from "../lib/http";
import { projectSummariesByIds, toProjectReport, toStakeSummary } from "../lib/serialize";
import { currentUser, requireUser, requireVerified } from "../lib/session";
import { applyPaymentStatus, createStakePayment, publicMollieError, refundStakePayment } from "../payments/mollie";
import { evaluateShipChecks, shipCheckMessage } from "./checks";

const REPORT_STATUSES = new Set<Stake["status"]>(["active", "shipped", "refunded", "missed"]);

export const stakesRouter = Router();

async function ownStake(userId: string, id: string): Promise<Stake> {
  const rows = await db.select().from(stakes).where(eq(stakes.id, id)).limit(1);
  const stake = rows[0];
  if (!stake || stake.userId !== userId) throw notFound("Stake");
  return stake;
}

stakesRouter.post("/", requireVerified, async (req, res) => {
  const user = currentUser(res);
  const body = parse(CreateStakeRequest, req.body);

  const projectRows = await db.select().from(projects).where(eq(projects.id, body.projectId)).limit(1);
  const project = projectRows[0];
  if (!project || project.userId !== user.id) throw notFound("Project");

  const active = await db
    .select({ id: stakes.id })
    .from(stakes)
    .where(and(eq(stakes.projectId, project.id), eq(stakes.status, "active")))
    .limit(1);
  if (active.length > 0) throw conflict("Already reviving");

  const provisionalDeadline = new Date(Date.now() + body.deadlineDays * 86_400_000);
  const inserted = await db
    .insert(stakes)
    .values({
      projectId: project.id,
      userId: user.id,
      amountCents: STAKE_AMOUNT_CENTS,
      deadlineDays: body.deadlineDays,
      deadlineAt: provisionalDeadline,
      status: "pending",
    })
    .returning();
  const stake = inserted[0];
  if (!stake) throw new HttpError(500, "INTERNAL", "Could not create stake");

  let payment: Awaited<ReturnType<typeof createStakePayment>>;
  try {
    payment = await createStakePayment({
      stakeId: stake.id,
      userId: user.id,
      projectId: project.id,
      title: project.title,
      deadlineDays: body.deadlineDays,
    });
  } catch (err) {
    await db.delete(stakes).where(eq(stakes.id, stake.id));
    throw err;
  }

  await db.update(stakes).set({ molliePaymentId: payment.id }).where(eq(stakes.id, stake.id));
  try {
    await db.insert(payments).values({
      molliePaymentId: payment.id,
      stakeId: stake.id,
      userId: user.id,
      amountCents: payment.amountCents,
      status: payment.status,
      raw: payment.raw,
    });
  } catch (err) {
    console.error(`payments insert failed for ${payment.id}:`, err instanceof Error ? err.message : err);
  }

  send(res, CreateStakeResponse, {
    stake: toStakeSummary({ ...stake, molliePaymentId: payment.id }),
    checkoutUrl: payment.checkoutUrl,
  });
});

stakesRouter.get("/:id", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = Uuid.parse(req.params.id);
  let stake = await ownStake(user.id, id);

  if (stake.status === "pending" && stake.molliePaymentId) {
    try {
      await applyPaymentStatus(stake.molliePaymentId);
    } catch (err) {
      console.error(`stake ${stake.id} refresh failed:`, publicMollieError(err));
    }
    const again = await db.select().from(stakes).where(eq(stakes.id, stake.id)).limit(1);
    if (again[0]) stake = again[0];
  }

  const summaries = await projectSummariesByIds([stake.projectId]);
  const projectSummary = summaries[0];
  if (!projectSummary) throw notFound("Project");

  let report = null;
  if (REPORT_STATUSES.has(stake.status)) {
    const projectRows = await db.select().from(projects).where(eq(projects.id, stake.projectId)).limit(1);
    const project = projectRows[0];
    report = project ? toProjectReport(project) : null;
  }

  send(res, StakeDetailResponse, {
    stake: toStakeSummary(stake),
    project: projectSummary,
    report,
  });
});

stakesRouter.post("/:id/ship", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = Uuid.parse(req.params.id);
  const body = parse(ShipStakeRequest, req.body);
  const stake = await ownStake(user.id, id);
  if (stake.status !== "active") throw conflict("Stake is not active");

  const projectRows = await db.select().from(projects).where(eq(projects.id, stake.projectId)).limit(1);
  const project = projectRows[0];
  if (!project) throw notFound("Project");

  const checks = await evaluateShipChecks(project, stake.paidAt, body.demoUrl);
  if (!checks.newPush || !checks.demoUrlOk) {
    await db.update(stakes).set({ shipCheck: checks }).where(eq(stakes.id, stake.id));
    throw new HttpError(422, "SHIP_CHECK_FAILED", shipCheckMessage(checks));
  }

  const shippedAt = new Date();
  const shipped = await db.transaction(async (tx) => {
    const updated = await tx
      .update(stakes)
      .set({
        status: "shipped",
        demoUrl: body.demoUrl,
        shippedAt,
        shipCheck: checks,
      })
      .where(and(eq(stakes.id, stake.id), eq(stakes.status, "active")))
      .returning();
    const row = updated[0];
    if (!row) return null;
    await tx.update(projects).set({ stage: "shipped" }).where(eq(projects.id, row.projectId));
    return row;
  });
  if (!shipped) throw conflict("Stake is not active");

  await recordEvent("shipped", shipped.userId, { projectId: shipped.projectId, stakeId: shipped.id });

  let refundId: string | null = null;
  if (!shipped.molliePaymentId) {
    console.error(`ship ${shipped.id}: no mollie payment id, skipping refund`);
  } else {
    try {
      refundId = await refundStakePayment(shipped.molliePaymentId, shipped.amountCents);
    } catch (err) {
      console.error(`mollie refund failed for stake ${shipped.id}:`, publicMollieError(err));
    }
  }

  if (refundId) {
    const refundedAt = new Date();
    await db
      .update(stakes)
      .set({ status: "refunded", mollieRefundId: refundId, refundedAt })
      .where(eq(stakes.id, shipped.id));
    await recordEvent("refunded", shipped.userId, { projectId: shipped.projectId, stakeId: shipped.id });
  }

  const freshRows = await db.select().from(stakes).where(eq(stakes.id, shipped.id)).limit(1);
  const fresh = freshRows[0] ?? shipped;
  send(res, ShipStakeResponse, {
    stake: toStakeSummary(fresh),
    checks,
    refundId,
  });
});
