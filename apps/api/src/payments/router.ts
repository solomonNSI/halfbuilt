import { Router } from "express";
import { applyPaymentStatus, publicMollieError } from "./mollie";

// Mounted at /webhooks with urlencoded parsing.
export const mollieWebhookRouter = Router();

/** Mollie posts `id=tr_...`. Always 200 so they don't retry on our bugs; the handler is idempotent. */
mollieWebhookRouter.post("/mollie", async (req, res) => {
  const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
  if (!id) {
    res.status(200).end();
    return;
  }
  try {
    await applyPaymentStatus(id);
  } catch (err) {
    console.error(`mollie webhook ${id}:`, publicMollieError(err));
  }
  res.status(200).end();
});
