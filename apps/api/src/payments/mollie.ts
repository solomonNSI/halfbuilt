import createMollieClient, { type MollieClient } from "@mollie/api-client";
import { and, db, eq, payments, planCheckouts, stakes, users, type Stake } from "@halfbuilt/db";
import { planCovers, STAKE_AMOUNT_CENTS } from "@halfbuilt/shared";
import { env } from "../env";
import { recordEvent } from "../lib/events";
import { HttpError } from "../lib/http";
import { startDeepReview } from "../stakes/deep-review";

const FAILED_PAYMENT_STATUSES = new Set(["failed", "canceled", "expired"]);

let cached: MollieClient | undefined;

/** tsx/CJS interop sometimes hands us the module object instead of the factory. */
function resolveMollieFactory(imported: unknown): (options: { apiKey: string }) => MollieClient {
  if (typeof imported === "function") return imported as (options: { apiKey: string }) => MollieClient;
  if (typeof imported === "object" && imported !== null) {
    const mod = imported as { default?: unknown; createMollieClient?: unknown };
    if (typeof mod.default === "function") return mod.default as (options: { apiKey: string }) => MollieClient;
    if (typeof mod.createMollieClient === "function") {
      return mod.createMollieClient as (options: { apiKey: string }) => MollieClient;
    }
  }
  throw new Error("Could not load @mollie/api-client");
}

/** Test-mode Mollie client. Throws a clear error when the key is missing or not a test_ key. */
export function getMollie(): MollieClient {
  const key = env.MOLLIE_API_KEY?.trim();
  if (!key) throw new Error("MOLLIE_API_KEY is not set");
  if (!key.startsWith("test_")) {
    throw new Error("MOLLIE_API_KEY must start with test_ (Halfbuilt is Mollie test mode only)");
  }
  if (!cached) {
    process.env.MOLLIE_SUPPRESS_DEPRECATION_WARNING ??= "1";
    const factory = resolveMollieFactory(createMollieClient);
    cached = factory({ apiKey: key });
  }
  return cached;
}

export function publicMollieError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "Mollie request failed";
  return msg.replace(/live_[A-Za-z0-9]+/g, "live_[redacted]").replace(/test_[A-Za-z0-9]+/g, "test_[redacted]");
}

function eurosFromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

function centsFromMollieValue(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return STAKE_AMOUNT_CENTS;
  return Math.round(parsed * 100);
}

/** Mollie rejects webhook URLs it cannot reach. Omit localhost / loopback. */
export function publicWebhookUrl(): string | undefined {
  try {
    const host = new URL(env.mollieWebhookUrl).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]") return undefined;
    return env.mollieWebhookUrl;
  } catch {
    return undefined;
  }
}

function stakeDescription(title: string, deadlineDays: number): string {
  const short = title.replace(/\s+/g, " ").trim().slice(0, 140);
  return `Halfbuilt stake: revive ${short} in ${deadlineDays} days`;
}

function mollieStatusCode(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "statusCode" in err) {
    const code = (err as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

function metadataStakeId(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null || !("stakeId" in metadata)) return null;
  const stakeId = (metadata as { stakeId?: unknown }).stakeId;
  return typeof stakeId === "string" ? stakeId : null;
}

function metadataPlanCheckoutId(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const record = metadata as { kind?: unknown; planCheckoutId?: unknown };
  if (record.kind !== "plan" || typeof record.planCheckoutId !== "string") return null;
  return record.planCheckoutId;
}

type PaymentSnapshot = {
  id: string;
  status: string;
  amount: { currency: string; value: string };
  amountRefunded?: { currency: string; value: string };
  description: string;
  metadata: unknown;
  paidAt?: string;
  createdAt: string;
  method?: string;
  mode?: string;
  getCheckoutUrl?: () => string | null;
  _links?: { checkout?: { href?: string } };
};

const REUSABLE_PAYMENT_STATUSES = new Set(["open", "pending", "authorized"]);

function paymentRaw(payment: PaymentSnapshot): Record<string, unknown> {
  return {
    id: payment.id,
    status: payment.status,
    amount: payment.amount,
    description: payment.description,
    metadata: payment.metadata ?? null,
    paidAt: payment.paidAt ?? null,
    createdAt: payment.createdAt,
    method: payment.method ?? null,
    mode: payment.mode ?? null,
  };
}

function checkoutUrlOf(payment: PaymentSnapshot): string | null {
  const fromHelper = payment.getCheckoutUrl?.() ?? null;
  return fromHelper ?? payment._links?.checkout?.href ?? null;
}

function isFullyRefunded(payment: PaymentSnapshot): boolean {
  const total = centsFromMollieValue(payment.amount.value);
  if (total <= 0 || !payment.amountRefunded) return false;
  return centsFromMollieValue(payment.amountRefunded.value) >= total;
}

async function existingRefundId(paymentId: string): Promise<string | null> {
  try {
    const page = await getMollie().paymentRefunds.page({ paymentId });
    return page[0]?.id ?? null;
  } catch (err) {
    console.error(`refund lookup failed for ${paymentId}:`, publicMollieError(err));
    return null;
  }
}

/** `shipped` → `refunded` once. A null refund id still flips the status when Mollie already shows a full refund. */
export async function confirmStakeRefunded(stake: Stake, refundId: string | null): Promise<boolean> {
  const updated = await db
    .update(stakes)
    .set({
      status: "refunded",
      refundedAt: new Date(),
      ...(refundId ? { mollieRefundId: refundId } : {}),
    })
    .where(and(eq(stakes.id, stake.id), eq(stakes.status, "shipped")))
    .returning({ id: stakes.id });
  if (updated.length === 0) return false;
  console.log(`stake ${stake.id} refunded`);
  await recordEvent("refunded", stake.userId, { projectId: stake.projectId, stakeId: stake.id });
  return true;
}

export type CreatedStakePayment = {
  id: string;
  status: string;
  checkoutUrl: string;
  amountCents: number;
  raw: Record<string, unknown>;
};

/** Create the €5 test payment for a pending stake. Mollie failures become 502. */
export async function createStakePayment(input: {
  stakeId: string;
  userId: string;
  projectId: string;
  title: string;
  deadlineDays: number;
}): Promise<CreatedStakePayment> {
  let mollie: MollieClient;
  try {
    mollie = getMollie();
  } catch (err) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
  }

  const webhookUrl = publicWebhookUrl();
  let payment: PaymentSnapshot;
  try {
    payment = await mollie.payments.create({
      amount: { currency: "EUR", value: eurosFromCents(STAKE_AMOUNT_CENTS) },
      description: stakeDescription(input.title, input.deadlineDays),
      redirectUrl: `${env.WEB_ORIGIN}/stake/${input.stakeId}`,
      metadata: {
        stakeId: input.stakeId,
        userId: input.userId,
        projectId: input.projectId,
      },
      ...(webhookUrl ? { webhookUrl } : {}),
    });
  } catch (err) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
  }

  const checkoutUrl = checkoutUrlOf(payment);
  if (!checkoutUrl || !checkoutUrl.startsWith("http")) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", "Mollie did not return a checkout URL");
  }

  console.log(`mollie payment ${payment.id} created (${webhookUrl ? "webhook set" : "no webhook; localhost"})`);
  return {
    id: payment.id,
    status: payment.status,
    checkoutUrl,
    amountCents: centsFromMollieValue(payment.amount.value),
    raw: paymentRaw(payment),
  };
}

/** Test checkout that upgrades the user to Pro or Elite. Mollie failures become 502. */
export async function createPlanPayment(input: {
  checkoutId: string;
  userId: string;
  plan: "pro" | "elite";
  amountCents: number;
}): Promise<CreatedStakePayment> {
  let mollie: MollieClient;
  try {
    mollie = getMollie();
  } catch (err) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
  }

  const webhookUrl = publicWebhookUrl();
  let payment: PaymentSnapshot;
  try {
    payment = await mollie.payments.create({
      amount: { currency: "EUR", value: eurosFromCents(input.amountCents) },
      description: input.plan === "elite" ? "Halfbuilt Elite" : "Halfbuilt Pro",
      redirectUrl: `${env.WEB_ORIGIN}/plans?checkout=${input.checkoutId}`,
      metadata: {
        kind: "plan",
        planCheckoutId: input.checkoutId,
        userId: input.userId,
        plan: input.plan,
      },
      ...(webhookUrl ? { webhookUrl } : {}),
    });
  } catch (err) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", publicMollieError(err));
  }

  const checkoutUrl = checkoutUrlOf(payment);
  if (!checkoutUrl || !checkoutUrl.startsWith("http")) {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", "Mollie did not return a checkout URL");
  }

  console.log(`mollie plan payment ${payment.id} created`);
  return {
    id: payment.id,
    status: payment.status,
    checkoutUrl,
    amountCents: centsFromMollieValue(payment.amount.value),
    raw: paymentRaw(payment),
  };
}

async function findStakeForPayment(molliePaymentId: string, metadata: unknown): Promise<Stake | null> {
  const byPayment = await db.select().from(stakes).where(eq(stakes.molliePaymentId, molliePaymentId)).limit(1);
  if (byPayment[0]) return byPayment[0];
  const stakeId = metadataStakeId(metadata);
  if (!stakeId) return null;
  const byMeta = await db.select().from(stakes).where(eq(stakes.id, stakeId)).limit(1);
  return byMeta[0] ?? null;
}

/** Live Mollie status plus checkout URL. Null when Mollie has no such payment. */
export async function readPayment(
  molliePaymentId: string,
): Promise<{ status: string; checkoutUrl: string | null } | null> {
  let payment: PaymentSnapshot;
  try {
    payment = await getMollie().payments.get(molliePaymentId);
  } catch (err) {
    if (mollieStatusCode(err) === 404) return null;
    throw err;
  }
  return { status: payment.status, checkoutUrl: checkoutUrlOf(payment) };
}

export function paymentIsReusable(status: string): boolean {
  return REUSABLE_PAYMENT_STATUSES.has(status);
}

async function applyPlanPayment(payment: PaymentSnapshot): Promise<void> {
  const checkoutId = metadataPlanCheckoutId(payment.metadata);
  if (!checkoutId) return;
  const rows = await db.select().from(planCheckouts).where(eq(planCheckouts.id, checkoutId)).limit(1);
  const checkout = rows[0];
  if (!checkout) {
    console.error(`mollie plan payment ${payment.id} has no local checkout`);
    return;
  }

  const amountCents = centsFromMollieValue(payment.amount.value);
  await db
    .insert(payments)
    .values({
      molliePaymentId: payment.id,
      userId: checkout.userId,
      amountCents,
      status: payment.status,
      raw: paymentRaw(payment),
    })
    .onConflictDoUpdate({
      target: payments.molliePaymentId,
      set: {
        userId: checkout.userId,
        amountCents,
        status: payment.status,
        raw: paymentRaw(payment),
        updatedAt: new Date(),
      },
    });

  if (payment.status === "paid") {
    const person = await db.select({ plan: users.plan }).from(users).where(eq(users.id, checkout.userId)).limit(1);
    const next = checkout.plan;
    if (person[0] && planCovers(next, person[0].plan)) {
      await db.update(users).set({ plan: next }).where(eq(users.id, checkout.userId));
    }
    await db
      .update(planCheckouts)
      .set({ status: "paid", paidAt: checkout.paidAt ?? new Date(), molliePaymentId: payment.id })
      .where(eq(planCheckouts.id, checkout.id));
    console.log(`user ${checkout.userId} plan checkout ${next} paid`);
    return;
  }

  if (FAILED_PAYMENT_STATUSES.has(payment.status)) {
    await db
      .update(planCheckouts)
      .set({ status: "failed", molliePaymentId: payment.id })
      .where(and(eq(planCheckouts.id, checkout.id), eq(planCheckouts.status, "pending")));
  }
}

/**
 * Fetch a Mollie payment and apply it to the linked stake.
 * Idempotent: paid only promotes `pending` → `active`; failed/canceled/expired only fail a `pending` stake.
 * A payment Mollie has fully refunded promotes `shipped` → `refunded`.
 * Unknown Mollie ids are logged and ignored (webhook still returns 200).
 */
export async function applyPaymentStatus(molliePaymentId: string): Promise<void> {
  const mollie = getMollie();
  let payment: PaymentSnapshot;
  try {
    payment = await mollie.payments.get(molliePaymentId);
  } catch (err) {
    if (mollieStatusCode(err) === 404) {
      console.error(`mollie payment not found: ${molliePaymentId}`);
      return;
    }
    throw err;
  }

  if (metadataPlanCheckoutId(payment.metadata)) {
    await applyPlanPayment(payment);
    return;
  }

  const stake = await findStakeForPayment(payment.id, payment.metadata);
  if (!stake) {
    console.error(`mollie payment ${payment.id} has no local stake`);
    return;
  }

  const amountCents = centsFromMollieValue(payment.amount.value);
  await db
    .insert(payments)
    .values({
      molliePaymentId: payment.id,
      stakeId: stake.id,
      userId: stake.userId,
      amountCents,
      status: payment.status,
      raw: paymentRaw(payment),
    })
    .onConflictDoUpdate({
      target: payments.molliePaymentId,
      set: {
        stakeId: stake.id,
        userId: stake.userId,
        amountCents,
        status: payment.status,
        raw: paymentRaw(payment),
        updatedAt: new Date(),
      },
    });

  if (isFullyRefunded(payment)) {
    if (stake.status === "shipped") {
      const refundId = stake.mollieRefundId ?? (await existingRefundId(payment.id));
      await confirmStakeRefunded(stake, refundId);
    }
    return;
  }

  if (payment.status === "paid") {
    const paidAt = payment.paidAt ? new Date(payment.paidAt) : new Date();
    const deadlineAt = new Date(paidAt.getTime() + stake.deadlineDays * 86_400_000);
    const activated = await db
      .update(stakes)
      .set({
        status: "active",
        paidAt,
        deadlineAt,
        molliePaymentId: stake.molliePaymentId ?? payment.id,
      })
      .where(and(eq(stakes.id, stake.id), eq(stakes.status, "pending")))
      .returning({ id: stakes.id });
    if (activated.length > 0) {
      console.log(`stake ${stake.id} active until ${deadlineAt.toISOString()}`);
      await recordEvent("stake_active", stake.userId, { projectId: stake.projectId, stakeId: stake.id });
      startDeepReview(stake.projectId);
    }
    return;
  }

  if (FAILED_PAYMENT_STATUSES.has(payment.status)) {
    const failed = await db
      .update(stakes)
      .set({ status: "failed", molliePaymentId: stake.molliePaymentId ?? payment.id })
      .where(and(eq(stakes.id, stake.id), eq(stakes.status, "pending")))
      .returning({ id: stakes.id });
    if (failed.length > 0) console.log(`stake ${stake.id} failed (${payment.status})`);
  }
}

/** Full-amount refund. Throws on Mollie errors; the caller keeps the stake `shipped` and returns refundId null. */
export async function refundStakePayment(paymentId: string, amountCents: number): Promise<string> {
  const refund = await getMollie().paymentRefunds.create({
    paymentId,
    amount: { currency: "EUR", value: eurosFromCents(amountCents) },
    description: "Halfbuilt stake refund: shipped on time",
  });
  return refund.id;
}
