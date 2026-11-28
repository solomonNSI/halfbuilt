import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  GITHUB_TOKEN: z.string().min(1),
  GITHUB_OAUTH_CLIENT_ID: z.string().optional(),
  GITHUB_OAUTH_CLIENT_SECRET: z.string().optional(),
  GITHUB_OAUTH_CLIENT_ID_DEV: z.string().optional(),
  GITHUB_OAUTH_CLIENT_SECRET_DEV: z.string().optional(),
  GITHUB_OAUTH_CALLBACK_URL: z.string().default("http://localhost:3000/auth/github/callback"),
  MOLLIE_API_KEY: z.string().optional(),
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  API_ORIGIN: z.string().default("http://localhost:4000"),
});

const parsed = EnvSchema.parse(process.env);

if (parsed.MOLLIE_API_KEY?.startsWith("live_")) {
  throw new Error("Refusing to boot: MOLLIE_API_KEY is a live_ key. Halfbuilt runs in Mollie test mode only.");
}

const isProd = parsed.NODE_ENV === "production";

export const env = {
  ...parsed,
  isProd,
  githubOAuth: {
    clientId: (isProd ? parsed.GITHUB_OAUTH_CLIENT_ID : parsed.GITHUB_OAUTH_CLIENT_ID_DEV ?? parsed.GITHUB_OAUTH_CLIENT_ID) ?? "",
    clientSecret:
      (isProd ? parsed.GITHUB_OAUTH_CLIENT_SECRET : parsed.GITHUB_OAUTH_CLIENT_SECRET_DEV ?? parsed.GITHUB_OAUTH_CLIENT_SECRET) ?? "",
    callbackUrl: parsed.GITHUB_OAUTH_CALLBACK_URL,
  },
  /** Mollie posts here; must be publicly reachable (prod: https://halfbuiltapi.solomon.wtf/webhooks/mollie). */
  mollieWebhookUrl: `${parsed.API_ORIGIN}/webhooks/mollie`,
};
