import { Router } from "express";
import { notImplemented } from "../lib/http";

export const meRouter = Router();

meRouter.get("/", () => {
  throw notImplemented("GET /api/me");
});
