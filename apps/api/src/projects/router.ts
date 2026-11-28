import { Router } from "express";
import { notImplemented } from "../lib/http";

export const projectsRouter = Router();

projectsRouter.get("/:id", () => {
  throw notImplemented("GET /api/projects/:id");
});

projectsRouter.patch("/:id", () => {
  throw notImplemented("PATCH /api/projects/:id");
});

projectsRouter.post("/", () => {
  throw notImplemented("POST /api/projects");
});
