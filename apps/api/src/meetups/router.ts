import { Router } from "express";
import { notImplemented } from "../lib/http";

export const meetupsRouter = Router();

meetupsRouter.get("/", () => {
  throw notImplemented("GET /api/meetups");
});

meetupsRouter.post("/", () => {
  throw notImplemented("POST /api/meetups");
});

meetupsRouter.post("/:id/respond", () => {
  throw notImplemented("POST /api/meetups/:id/respond");
});

meetupsRouter.post("/:id/progress", () => {
  throw notImplemented("POST /api/meetups/:id/progress");
});
