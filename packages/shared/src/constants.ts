export const SESSION_COOKIE = "hb_session";
export const STAKE_AMOUNT_CENTS = 500;
export const STAKE_DEADLINE_DAYS = [7, 14] as const;
/** "6-7": six pre-selected on the graph, up to seven. */
export const DEFAULT_SELECTED_PROJECTS = 6;
export const MAX_SELECTED_PROJECTS = 7;
export const MAX_REPOS_PER_USER = 15;
export const STALLED_AFTER_DAYS = 60;
export const README_MAX_CHARS = 6000;
export const EMBEDDING_DIMENSIONS = 1536;
export const TWIN_LABEL_MAX_WORDS = 6;
export const SEED_GITHUB_LOGIN = "solomonNSI";
export const SEED_REPO_COUNT = 5;
/** A meetup chat stays short: a few lines, not an inbox. Free cap; Pro raises it. */
export const MEETUP_MESSAGE_MAX_CHARS = 160;
export const MEETUP_MESSAGE_LIMIT = 8;

export const PLANS = ["free", "pro", "elite"] as const;
type PlanId = (typeof PLANS)[number];

/** €9 test checkout. Distinct from the €5 stake so Mollie shows a second product. */
export const PRO_PRICE_CENTS = 900;
/** €19 test checkout. ChatGPT and work that never became a repo. */
export const ELITE_PRICE_CENTS = 1900;

const PLAN_RANK: Record<PlanId, number> = { free: 0, pro: 1, elite: 2 };

/** True when `have` includes everything `need` unlocks. Elite includes Pro. */
export function planCovers(have: PlanId, need: PlanId): boolean {
  return PLAN_RANK[have] >= PLAN_RANK[need];
}

export const PLAN_PERKS = {
  free: { priceCents: 0, repos: 5, graphSlots: 6, contacts: 0, messages: 8, modelLabel: "Standard reviewer" },
  pro: { priceCents: PRO_PRICE_CENTS, repos: 15, graphSlots: 12, contacts: 12, messages: 24, modelLabel: "Deep model" },
  elite: { priceCents: ELITE_PRICE_CENTS, repos: 15, graphSlots: 12, contacts: 12, messages: 24, modelLabel: "Deep model" },
} as const;

export function chatMessageLimit(a: PlanId, b: PlanId): number {
  return Math.max(PLAN_PERKS[a].messages, PLAN_PERKS[b].messages);
}
