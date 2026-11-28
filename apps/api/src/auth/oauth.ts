import { env } from "../env";

export type OauthIdentity = {
  login: string;
  githubId: number;
  name: string | null;
  avatarUrl: string | null;
  bio: string | null;
};

/** Exchange an OAuth code for an access token. The token is not stored. */
export async function exchangeGithubCode(code: string): Promise<string> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "halfbuilt",
    },
    body: new URLSearchParams({
      client_id: env.githubOAuth.clientId,
      client_secret: env.githubOAuth.clientSecret,
      code,
      redirect_uri: env.githubOAuth.callbackUrl,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GitHub token exchange failed (${res.status})`);
  const body = (await res.json()) as { access_token?: unknown; error_description?: unknown; error?: unknown };
  if (typeof body.access_token !== "string" || body.access_token.length === 0) {
    const detail = typeof body.error_description === "string" ? body.error_description : "GitHub token exchange failed";
    throw new Error(detail.slice(0, 180));
  }
  return body.access_token;
}

/** Identity only. Caller must drop the token after this returns. */
export async function fetchGithubIdentity(token: string): Promise<OauthIdentity> {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "halfbuilt",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GitHub identity lookup failed (${res.status})`);
  const body = (await res.json()) as Record<string, unknown>;
  if (typeof body.login !== "string" || typeof body.id !== "number") {
    throw new Error("GitHub identity payload was incomplete");
  }
  return {
    login: body.login,
    githubId: body.id,
    name: typeof body.name === "string" && body.name.trim().length > 0 ? body.name.trim() : null,
    avatarUrl: typeof body.avatar_url === "string" ? body.avatar_url : null,
    bio: typeof body.bio === "string" && body.bio.trim().length > 0 ? body.bio.trim() : null,
  };
}
