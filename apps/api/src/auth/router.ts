import { Router } from "express";
import { endSession } from "../lib/session";
import { notImplemented } from "../lib/http";

export const authRouter = Router();

authRouter.get("/github", () => {
  throw notImplemented("GET /auth/github");
});

authRouter.get("/github/callback", () => {
  throw notImplemented("GET /auth/github/callback");
});

authRouter.post("/logout", async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});
