import { Router } from "express";
import { notImplemented } from "../lib/http";

export const stakesRouter = Router();

stakesRouter.post("/", () => {
  throw notImplemented("POST /api/stakes");
});

stakesRouter.get("/:id", () => {
  throw notImplemented("GET /api/stakes/:id");
});

stakesRouter.post("/:id/ship", () => {
  throw notImplemented("POST /api/stakes/:id/ship");
});
