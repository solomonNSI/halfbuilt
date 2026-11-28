import cookieParser from "cookie-parser";
import express from "express";
import { authRouter } from "./auth/router";
import { env } from "./env";
import { graphRouter } from "./graph/router";
import { errorHandler } from "./lib/http";
import { loadUser } from "./lib/session";
import { meRouter } from "./me/router";
import { plansRouter } from "./plans/router";
import { meetupsRouter } from "./meetups/router";
import { mollieWebhookRouter } from "./payments/router";
import { projectsRouter } from "./projects/router";
import { scanRouter } from "./scan/router";
import { stakesRouter } from "./stakes/router";

export function createApp() {
  const app = express();
  app.set("trust proxy", true);
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Mollie posts form-encoded `id=tr_...`; mounted before JSON parsing on purpose.
  app.use("/webhooks", express.urlencoded({ extended: false }), mollieWebhookRouter);

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser(env.SESSION_SECRET));
  app.use(loadUser);

  app.use("/auth", authRouter); // GET /auth/github, /auth/github/callback, POST /auth/logout
  app.use("/api", scanRouter); // POST /api/join, GET /api/scan/status, POST /api/scan
  app.use("/api/me", meRouter); // GET /api/me
  app.use("/api/plans", plansRouter); // POST /api/plans/checkout, GET /api/plans/checkout/:id
  app.use("/api/projects", projectsRouter); // GET/PATCH /api/projects/:id, POST /api/projects
  app.use("/api", graphRouter); // GET /api/graph, GET /api/wall
  app.use("/api/stakes", stakesRouter); // POST /api/stakes, GET /api/stakes/:id, POST /api/stakes/:id/ship
  app.use("/api/meetups", meetupsRouter); // GET/POST /api/meetups, POST /api/meetups/:id/respond, POST /api/meetups/:id/progress

  app.use(errorHandler);
  return app;
}
