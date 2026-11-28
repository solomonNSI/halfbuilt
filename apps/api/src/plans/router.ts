import { Router } from "express";
import { and, db, desc, eq, planCheckouts, users } from "@halfbuilt/db";
import {
  CreatePlanCheckoutRequest,
  CreatePlanCheckoutResponse,
  PLAN_PERKS,
  PlanCheckoutResponse,
  Uuid,
  planCovers,
} from "@halfbuilt/shared";
import { badRequest, conflict, HttpError, notFound, parse, send } from "../lib/http";
import { currentUser, requireUser } from "../lib/session";
import { applyPaymentStatus, createPlanPayment, paymentIsReusable, publicMollieError, readPayment } from "../payments/mollie";

export const plansRouter = Router();

plansRouter.post("/checkout", requireUser, async (req, res) => {
  const body = parse(CreatePlanCheckoutRequest, req.body);
  const user = currentUser(res);
  if (planCovers(user.plan, body.plan)) throw conflict(`You're already on ${body.plan === "elite" ? "Elite" : "Pro"}`);

  const pending = await db
    .select()
    .from(planCheckouts)
    .where(and(eq(planCheckouts.userId, user.id), eq(planCheckouts.plan, body.plan), eq(planCheckouts.status, "pending")))
    .orderBy(desc(planCheckouts.createdAt));

  for (const row of pending) {
    if (!row.molliePaymentId) continue;
    try {
      await applyPaymentStatus(row.molliePaymentId);
    } catch (err) {
      throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
    }
    const freshUser = await db.select({ plan: users.plan }).from(users).where(eq(users.id, user.id)).limit(1);
    if (freshUser[0] && planCovers(freshUser[0].plan, body.plan)) {
      throw conflict(`You're already on ${body.plan === "elite" ? "Elite" : "Pro"}`);
    }
    const live = await readPayment(row.molliePaymentId);
    if (live && paymentIsReusable(live.status) && live.checkoutUrl) {
      send(res, CreatePlanCheckoutResponse, { checkoutId: row.id, checkoutUrl: live.checkoutUrl });
      return;
    }
  }

  const inserted = await db
    .insert(planCheckouts)
    .values({ userId: user.id, plan: body.plan, amountCents: PLAN_PERKS[body.plan].priceCents, status: "pending" })
    .returning();
  const checkout = inserted[0];
  if (!checkout) throw new HttpError(500, "INTERNAL", "Could not start checkout");

  let payment: Awaited<ReturnType<typeof createPlanPayment>>;
  try {
    payment = await createPlanPayment({
      checkoutId: checkout.id,
      userId: user.id,
      plan: body.plan,
      amountCents: PLAN_PERKS[body.plan].priceCents,
    });
  } catch (err) {
    await db.delete(planCheckouts).where(eq(planCheckouts.id, checkout.id));
    throw err;
  }

  await db.update(planCheckouts).set({ molliePaymentId: payment.id }).where(eq(planCheckouts.id, checkout.id));
  send(res, CreatePlanCheckoutResponse, { checkoutId: checkout.id, checkoutUrl: payment.checkoutUrl });
});

plansRouter.get("/checkout/:id", requireUser, async (req, res) => {
  const user = currentUser(res);
  const id = parse(Uuid, routeId(req.params.id));
  const rows = await db.select().from(planCheckouts).where(eq(planCheckouts.id, id)).limit(1);
  const checkout = rows[0];
  if (!checkout || checkout.userId !== user.id) throw notFound("Checkout");

  if (checkout.molliePaymentId && checkout.status === "pending") {
    try {
      await applyPaymentStatus(checkout.molliePaymentId);
    } catch (err) {
      throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
    }
  }

  const fresh = await db.select().from(planCheckouts).where(eq(planCheckouts.id, id)).limit(1);
  const row = fresh[0] ?? checkout;
  const person = await db.select({ plan: users.plan }).from(users).where(eq(users.id, user.id)).limit(1);
  send(res, PlanCheckoutResponse, {
    id: row.id,
    status: row.status,
    plan: person[0]?.plan ?? user.plan,
  });
});

function routeId(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  throw badRequest("Missing id");
}
