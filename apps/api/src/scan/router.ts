import { Router } from "express";
import { notImplemented } from "../lib/http";

export const scanRouter = Router();

scanRouter.post("/join", () => {
  throw notImplemented("POST /api/join");
});

scanRouter.get("/scan/status", () => {
  throw notImplemented("GET /api/scan/status");
});

scanRouter.post("/scan", () => {
  throw notImplemented("POST /api/scan");
});
