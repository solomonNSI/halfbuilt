import { ReviewerOutput, TwinPick } from "@halfbuilt/shared";
import { z } from "zod";

/**
 * Strict structured outputs reject min/max, format, and pattern.
 * Those limits are enforced locally with Zod after the reply.
 */
const STRIP = new Set([
  "$schema",
  "$id",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "default",
  "uniqueItems",
  "minProperties",
  "maxProperties",
  "description",
]);

function sanitize(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitize);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (STRIP.has(key)) continue;
    out[key] = sanitize(value);
  }
  if (out.type === "object" && out.properties && typeof out.properties === "object" && !Array.isArray(out.properties)) {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties);
  }
  return out;
}

function openAiSchema(schema: z.ZodType): Record<string, unknown> {
  const sanitized = sanitize(z.toJSONSchema(schema, { target: "draft-07" }));
  if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) {
    throw new Error("OpenAI schema root must be an object");
  }
  return sanitized as Record<string, unknown>;
}

const TwinResponse = z.object({
  picks: z.array(TwinPick).max(3),
});

const MeetupResponse = z.object({
  prompt: z.string(),
});

export const reviewerResponseSchema = openAiSchema(ReviewerOutput);
export const twinResponseSchema = openAiSchema(TwinResponse);
export const meetupResponseSchema = openAiSchema(MeetupResponse);

export function responseFormat(name: string, schema: Record<string, unknown>) {
  return {
    type: "json_schema" as const,
    json_schema: { name, strict: true, schema },
  };
}
