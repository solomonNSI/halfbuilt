import { Router } from "express";
import { JoinRequest, JoinResponse, RescanResponse, ScanStatusResponse } from "@halfbuilt/shared";
import { getUser } from "../github/client";
import { upsertGithubUser } from "../github/users";
import { recordEvent } from "../lib/events";
import { parse, send, notFound } from "../lib/http";
import { toUserPublic } from "../lib/serialize";
import { currentUser, requireUser, startSession } from "../lib/session";
import { beginScan, latestScanJob, readScanJob, toScanStatus } from "./runner";

export const scanRouter = Router();

scanRouter.post("/join", async (req, res) => {
  const body = parse(JoinRequest, req.body);
  const ghUser = await getUser(body.githubUsername);
  const user = await upsertGithubUser(ghUser, { verify: false });
  await startSession(res, user.id);
  const { job, firstJoin } = await beginScan(user.id);
  if (firstJoin) await recordEvent("join", user.id);
  const fresh = (await readScanJob(job.id)) ?? job;
  send(res, JoinResponse, { user: toUserPublic(user), scan: toScanStatus(fresh) });
});

scanRouter.get("/scan/status", requireUser, async (_req, res) => {
  const user = currentUser(res);
  const job = await latestScanJob(user.id);
  if (!job) throw notFound("Scan");
  send(res, ScanStatusResponse, toScanStatus(job));
});

scanRouter.post("/scan", requireUser, async (_req, res) => {
  const user = currentUser(res);
  const { job } = await beginScan(user.id);
  const fresh = (await readScanJob(job.id)) ?? job;
  send(res, RescanResponse, toScanStatus(fresh));
});
