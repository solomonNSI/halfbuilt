import { Router } from "express";

// Mounted at /webhooks with urlencoded parsing.
export const mollieWebhookRouter = Router();

mollieWebhookRouter.post("/mollie", (_req, res) => {
  res.status(200).end();
});
