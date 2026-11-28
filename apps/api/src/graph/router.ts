import { Router } from "express";
import { notImplemented } from "../lib/http";

export const graphRouter = Router();

graphRouter.get("/graph", () => {
  throw notImplemented("GET /api/graph");
});

graphRouter.get("/wall", () => {
  throw notImplemented("GET /api/wall");
});
