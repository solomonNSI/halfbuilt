import type { ErrorRequestHandler, Response } from "express";
import { ZodError, type z } from "zod";
import type { ApiError, ErrorCode } from "@halfbuilt/shared";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public extra: { verifyUrl?: string } = {},
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new HttpError(400, "BAD_REQUEST", msg);
export const unauthenticated = () => new HttpError(401, "UNAUTHENTICATED", "Join with your GitHub username first");
export const forbidden = (msg = "Not allowed") => new HttpError(403, "FORBIDDEN", msg);
export const notFound = (what = "Resource") => new HttpError(404, "NOT_FOUND", `${what} not found`);
export const conflict = (msg: string) => new HttpError(409, "CONFLICT", msg);

/** Parse and return `input` with a shared zod schema; throws a 400 on mismatch. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  return schema.parse(input);
}

/** Validate an outgoing payload against its shared schema, then send it. */
export function send<S extends z.ZodType>(res: Response, schema: S, payload: z.input<S>, status = 200): void {
  res.status(status).json(schema.parse(payload));
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    const body: ApiError = { error: { code: err.code, message: err.message, ...err.extra } };
    res.status(err.status).json(body);
    return;
  }
  if (err instanceof ZodError) {
    const body: ApiError = {
      error: { code: "BAD_REQUEST", message: err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") },
    };
    res.status(400).json(body);
    return;
  }
  console.error(err);
  const body: ApiError = { error: { code: "INTERNAL", message: "Something broke on our side" } };
  res.status(500).json(body);
};

export const notImplemented = (what: string) => new HttpError(501, "INTERNAL", `${what} not implemented yet`);
