import type { z } from "zod";
import {
  ApiError,
  CreateStakeResponse,
  ConnectChatgptResponse,
  CreatePlanCheckoutResponse,
  CreateUnpushedProjectResponse,
  GraphResponse,
  JoinResponse,
  MeResponse,
  MeetupResponse,
  MeetupsResponse,
  PatchProjectResponse,
  PlanCheckoutResponse,
  ProjectDetailResponse,
  RescanResponse,
  RoomCountResponse,
  ScanStatusResponse,
  ShipStakeResponse,
  StakeDetailResponse,
  VenuesResponse,
  WallResponse,
  type CreateMeetupRequest,
  type ConnectChatgptRequest,
  type CreatePlanCheckoutRequest,
  type CreateVenueRequest,
  type CreateStakeRequest,
  type CreateUnpushedProjectRequest,
  type ProgressMeetupRequest,
  type RespondMeetupRequest,
  type SendMeetupMessageRequest,
  type ErrorCode,
  type JoinRequest,
  type PatchProjectRequest,
  type ShipStakeRequest,
} from "@halfbuilt/shared";

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public verifyUrl?: string,
  ) {
    super(message);
  }
}

/** Browser-side typed fetch against same-origin /api (cookie included). */
async function request<S extends z.ZodType>(schema: S, path: string, init: RequestInit = {}): Promise<z.infer<S>> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 204) return schema.parse(undefined);
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ApiError.safeParse(body);
    if (parsed.success) {
      const e = parsed.data.error;
      throw new ApiRequestError(res.status, e.code, e.message, e.verifyUrl);
    }
    throw new ApiRequestError(res.status, "INTERNAL", `HTTP ${res.status}`);
  }
  return schema.parse(body);
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  join: (body: JoinRequest) => request(JoinResponse, "/api/join", { method: "POST", body: json(body) }),
  scanStatus: () => request(ScanStatusResponse, "/api/scan/status"),
  rescan: () => request(RescanResponse, "/api/scan", { method: "POST" }),
  me: () => request(MeResponse, "/api/me"),
  createPlanCheckout: (body: CreatePlanCheckoutRequest) =>
    request(CreatePlanCheckoutResponse, "/api/plans/checkout", { method: "POST", body: json(body) }),
  planCheckout: (id: string) => request(PlanCheckoutResponse, `/api/plans/checkout/${id}`),
  addVenue: (body: CreateVenueRequest) => request(VenuesResponse, "/api/me/venues", { method: "POST", body: json(body) }),
  removeVenue: (id: string) => request(VenuesResponse, `/api/me/venues/${id}`, { method: "DELETE" }),
  connectChatgpt: (body: ConnectChatgptRequest) =>
    request(ConnectChatgptResponse, "/api/me/chatgpt", { method: "POST", body: json(body) }),
  room: () => request(RoomCountResponse, "/api/room"),
  graph: (focus?: string) => request(GraphResponse, `/api/graph${focus ? `?focus=${focus}` : ""}`),
  wall: (since?: string) => request(WallResponse, `/api/wall${since ? `?since=${encodeURIComponent(since)}` : ""}`),
  project: (id: string) => request(ProjectDetailResponse, `/api/projects/${id}`),
  patchProject: (id: string, body: PatchProjectRequest) =>
    request(PatchProjectResponse, `/api/projects/${id}`, { method: "PATCH", body: json(body) }),
  createUnpushedProject: (body: CreateUnpushedProjectRequest) =>
    request(CreateUnpushedProjectResponse, "/api/projects", { method: "POST", body: json(body) }),
  /** On 403 VERIFY_REQUIRED, send the browser to err.verifyUrl. `returnTo` is where OAuth lands afterwards. */
  createStake: (body: CreateStakeRequest, returnTo = "/me") =>
    request(CreateStakeResponse, "/api/stakes", { method: "POST", body: json(body), headers: { "x-return-to": returnTo } }),
  stake: (id: string) => request(StakeDetailResponse, `/api/stakes/${id}`),
  shipStake: (id: string, body: ShipStakeRequest) =>
    request(ShipStakeResponse, `/api/stakes/${id}/ship`, { method: "POST", body: json(body) }),
  meetups: () => request(MeetupsResponse, "/api/meetups"),
  /** 409 CONFLICT when the other builder hasn't joined Halfbuilt themselves. */
  createMeetup: (body: CreateMeetupRequest) =>
    request(MeetupResponse, "/api/meetups", { method: "POST", body: json(body) }),
  respondMeetup: (id: string, body: RespondMeetupRequest) =>
    request(MeetupResponse, `/api/meetups/${id}/respond`, { method: "POST", body: json(body) }),
  progressMeetup: (id: string, body: ProgressMeetupRequest) =>
    request(MeetupResponse, `/api/meetups/${id}/progress`, { method: "POST", body: json(body) }),
  sendMeetupMessage: (id: string, body: SendMeetupMessageRequest) =>
    request(MeetupResponse, `/api/meetups/${id}/messages`, { method: "POST", body: json(body) }),
  logout: () => fetch("/auth/logout", { method: "POST", credentials: "include" }),
  verifyUrl: (returnTo: string) => `/auth/github?returnTo=${encodeURIComponent(returnTo)}`,
};
