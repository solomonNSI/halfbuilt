import { Router } from "express";
import { and, db, desc, eq, payments, projects, stakes, type Stake } from "@halfbuilt/db";
import {
  CreateStakeRequest,
  CreateStakeResponse,
  ShipChecks,
  ShipStakeRequest,
  ShipStakeResponse,
  SimulateMissResponse,
  STAKE_AMOUNT_CENTS,
  StakeDetailResponse,
  Uuid,
} from "@halfbuilt/shared";
import { env } from "../env";
import { recordEvent } from "../lib/events";
import { conflict, forbidden, HttpError, notFound, parse, send } from "../lib/http";
import { projectSummariesByIds, toProjectReport, toStakeSummary } from "../lib/serialize";
import { currentUser, requireUser, requireVerified } from "../lib/session";
import {
  applyPaymentStatus,
  confirmStakeRefunded,
  createStakePayment,
  paymentIsReusable,
  publicMollieError,
  readPayment,
  refundStakePayment,
} from "../payments/mollie";
import { evaluateShipChecks, livePushSignal, shipCheckMessage } from "./checks";
import { loadForfeitUser, loadTwinsAtStake, resolveMissed } from "./forfeit";

const REPORT_STATUSES = new Set<Stake["status"]>(["active", "shipped", "refunded", "missed"]);

export const stakesRouter = Router();

async function ownStake(userId: string, id: string): Promise<Stake> {
  const rows = await db.select().from(stakes).where(eq(stakes.id, id)).limit(1);
  const stake = rows[0];
  if (!stake || stake.userId !== userId) throw notFound("Stake");
  return stake;
}

function storedChecks(stake: Stake): ShipChecks {
  const raw = stake.shipCheck;
  if (typeof raw === "object" && raw !== null && "newPush" in raw && "demoUrlOk" in raw) {
    const checks = raw as { newPush?: unknown; demoUrlOk?: unknown };
    if (typeof checks.newPush === "boolean" && typeof checks.demoUrlOk === "boolean") {
      return { newPush: checks.newPush, demoUrlOk: checks.demoUrlOk };
    }
  }
  return { newPush: true, demoUrlOk: true };
}

async function reloadStake(id: string): Promise<Stake | null> {
  const rows = await db.select().from(stakes).where(eq(stakes.id, id)).limit(1);
  return rows[0] ?? null;
}

async function stakeDetail(stake: Stake) {
  const summaries = await projectSummariesByIds([stake.projectId]);
  const projectSummary = summaries[0];
  if (!projectSummary) throw notFound("Project");

  let report = null;
  let pushDetected: boolean | null | undefined;
  let pushedAt: string | null | undefined;
  if (REPORT_STATUSES.has(stake.status)) {
    const projectRows = await db.select().from(projects).where(eq(projects.id, stake.projectId)).limit(1);
    const project = projectRows[0];
    report = project ? toProjectReport(project) : null;
    if (stake.status === "active" && project) {
      const live = await livePushSignal(project, stake.paidAt);
      pushDetected = live.pushDetected;
      pushedAt = live.pushedAt;
    }
  }

  const base = {
    stake: toStakeSummary(stake),
    project: projectSummary,
    report,
    twinsAtStake: await loadTwinsAtStake(stake.projectId),
    forfeitTo: await loadForfeitUser(stake.forfeitToUserId),
  };
  if (stake.status !== "active") return base;
  return { ...base, pushDetected: pushDetected ?? null, pushedAt: pushedAt ?? null };
}

async function failPending(stakeId: string): Promise<void> {
  await db
    .update(stakes)
    .set({ status: "failed" })
    .where(and(eq(stakes.id, stakeId), eq(stakes.status, "pending")));
}

/** Newest open checkout for this user+project, or null after dead pendings are marked failed. */
async function reusablePending(userId: string, projectId: string): Promise<{ stake: Stake; checkoutUrl: string } | null> {
  const pending = await db
    .select()
    .from(stakes)
    .where(and(eq(stakes.userId, userId), eq(stakes.projectId, projectId), eq(stakes.status, "pending")))
    .orderBy(desc(stakes.createdAt));

  let reusable: { stake: Stake; checkoutUrl: string } | null = null;
  for (const row of pending) {
    if (!row.molliePaymentId) {
      await failPending(row.id);
      continue;
    }
    try {
      await applyPaymentStatus(row.molliePaymentId);
    } catch (err) {
      throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
    }
    const fresh = await reloadStake(row.id);
    if (!fresh || fresh.status !== "pending") {
      if (fresh?.status === "active") throw conflict("Already reviving");
      continue;
    }
    let live: { status: string; checkoutUrl: string | null } | null;
    try {
      live = await readPayment(fresh.molliePaymentId ?? row.molliePaymentId);
    } catch (err) {
      throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
    }
    if (!live) {
      await failPending(fresh.id);
      continue;
    }
    if (paymentIsReusable(live.status)) {
      if (live.checkoutUrl) {
        if (!reusable) reusable = { stake: fresh, checkoutUrl: live.checkoutUrl };
        continue;
      }
      if (reusable) continue;
      if (live.status === "open") {
        throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", "Mollie did not return a checkout URL");
      }
      throw conflict("Payment is still processing");
    }
    if (live.status === "paid") {
      if (!reusable) throw conflict("Already reviving");
      continue;
    }
    await failPending(fresh.id);
  }
  return reusable;
}

async function settleRefund(stake: Stake): Promise<{ refundId: string | null; stake: Stake }> {
  let refundId: string | null = null;
  if (!stake.molliePaymentId) {
    console.error(`ship ${stake.id}: no mollie payment id, skipping refund`);
  } else {
    try {
      refundId = await refundStakePayment(stake.molliePaymentId, stake.amountCents);
    } catch (err) {
      console.error(`mollie refund failed for stake ${stake.id}:`, publicMollieError(err));
      try {
        await applyPaymentStatus(stake.molliePaymentId);
      } catch (syncErr) {
        console.error(`refund sync failed for stake ${stake.id}:`, publicMollieError(syncErr));
      }
    }
  }

  if (refundId) await confirmStakeRefunded(stake, refundId);
  const fresh = (await reloadStake(stake.id)) ?? stake;
  return { refundId: fresh.mollieRefundId ?? refundId, stake: fresh };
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

  const existing = await reusablePending(user.id, project.id);
  if (existing) {
    send(res, CreateStakeResponse, {
      stake: toStakeSummary(existing.stake),
      checkoutUrl: existing.checkoutUrl,
    });
    return;
  }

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

  const needsSync =
    stake.molliePaymentId &&
    (stake.status === "pending" || (stake.status === "shipped" && !stake.mollieRefundId));
  if (needsSync && stake.molliePaymentId) {
    try {
      await applyPaymentStatus(stake.molliePaymentId);
    } catch (err) {
      console.error(`stake ${stake.id} refresh failed:`, publicMollieError(err));
    }
    const again = await db.select().from(stakes).where(eq(stakes.id, stake.id)).limit(1);
    if (again[0]) stake = again[0];
  }

  send(res, StakeDetailResponse, await stakeDetail(stake));
});

stakesRouter.post("/:id/simulate-miss", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = Uuid.parse(req.params.id);
  const stake = await ownStake(user.id, id);
  if (stake.status !== "active") throw conflict("Stake is not active");
  if (!env.MOLLIE_API_KEY?.startsWith("test_")) throw forbidden("Simulate-miss only runs with a Mollie test key");

  const bumped = await db
    .update(stakes)
    .set({ deadlineAt: new Date(Date.now() - 1000) })
    .where(and(eq(stakes.id, stake.id), eq(stakes.status, "active")))
    .returning();
  const ready = bumped[0];
  if (!ready) throw conflict("Stake is not active");

  const missed = (await resolveMissed(ready)) ?? (await reloadStake(stake.id));
  if (!missed) throw notFound("Stake");
  send(res, SimulateMissResponse, await stakeDetail(missed));
});

stakesRouter.post("/:id/ship", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = Uuid.parse(req.params.id);
  const stake = await ownStake(user.id, id);

  if (stake.status === "shipped" && !stake.mollieRefundId) {
    const settled = await settleRefund(stake);
    send(res, ShipStakeResponse, {
      stake: toStakeSummary(settled.stake),
      checks: storedChecks(stake),
      refundId: settled.refundId,
    });
    return;
  }

  const body = parse(ShipStakeRequest, req.body);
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

  const settled = await settleRefund(shipped);
  send(res, ShipStakeResponse, {
    stake: toStakeSummary(settled.stake),
    checks,
    refundId: settled.refundId,
  });
});
