import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GraphResponse,
  Stage,
  WallResponse,
  type GraphLink,
  type GraphNode,
  type ProjectSummary,
  type SpotlightItem,
  type StakeSummary,
  type UserPublic,
} from "@halfbuilt/shared";
import { SEED_GITHUB_LOGIN, STAKE_AMOUNT_CENTS } from "@halfbuilt/shared";

const __dir = dirname(fileURLToPath(import.meta.url));

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

const iso = (d: Date) => d.toISOString();

const LOGINS = [
  "maya_kites",
  "devon_stall",
  "petra_wip",
  "rico_half",
  "nina_abandon",
  "omar_fork",
  "lyra_rust",
  "cass_bin",
  "ike_demo",
  "juno_mvp",
  "hal_todo",
  "vera_ship",
  "pax_queue",
  "sage_cli",
  "tess_bot",
  "uno_cache",
  "wren_api",
  "xan_grid",
  "yuki_lint",
  "zoe_pair",
  "arlo_patch",
  "bev_sync",
  "cole_mesh",
  "dina_loop",
  "eden_yaml",
  "finn_hook",
  "greta_sql",
  "hugo_void",
  "iris_nav",
  "jett_wave",
  "kira_docs",
  "levi_ping",
  "milo_gate",
  "nova_tile",
  "owen_blob",
  "piper_scan",
  "quinn_edit",
  "reid_push",
  "suki_rate",
  "theo_pack",
  "uma_tag",
  "vito_pull",
  "willa_diff",
  "xena_port",
  "yuri_bind",
  "zara_mux",
  "abel_byte",
  "bree_cron",
  "cian_flux",
  "dahl_relay",
  "evan_stub",
  "faye_meta",
  "glen_heap",
  "hope_idle",
  "ivan_zero",
  "jade_stack",
  "kurt_phase",
  "luna_shard",
  "marc_bolt",
  "neal_craft",
  "opal_wire",
  "paul_glyph",
  SEED_GITHUB_LOGIN,
] as const;

const TITLES = [
  "ghostcommit",
  "readme-pending",
  "sidequest-api",
  "weekend-saas",
  "abandon-ship",
  "todo-forever",
  "mvp-never",
  "hackathon-leftovers",
  "unmerged-dreams",
  "cli-wip",
  "bot-halfalive",
  "cache-me-if-you-can",
  "queue-theory",
  "lint-roller",
  "pair-program-solo",
];

const ONE_LINERS = [
  "Real ambition, zero follow-through.",
  "Solid README, dormant repo.",
  "Could ship in a weekend with shame.",
  "Reviewer believes the idea; the commits disagree.",
  "Classic hackathon hangover project.",
  "Architecture blog in repo form.",
  "One env var from production. Maybe two.",
  "Tests exist; author does not.",
  "Twin energy: same itch, different stack.",
  "Finishing line is visible from git log.",
];

const TWIN_LABELS = [
  "both abandoned WhatsApp bots",
  "same todo app shape",
  "dueling markdown CMS",
  "parallel Rust CLI tools",
  "unfinished Stripe wrappers",
  "competing podcast indexers",
  "two half-built Discord bots",
  "matching recipe scrapers",
  "twin fitness trackers stalled",
  "shared obsession with cron UIs",
  "both promised AI agents",
  "same hackathon parking lot",
  "dueling link shorteners",
  "parallel email digest tools",
  "unfinished map widgets",
];

const STAGES: Stage[] = ["idea", "mvp", "stalled", "shipped"];

function avatarFor(login: string): string {
  return `https://avatars.githubusercontent.com/${login}?s=80`;
}

function makeStake(
  projectId: string,
  userId: string,
  deadlineAt: Date,
  status: StakeSummary["status"] = "active",
): StakeSummary {
  const created = new Date(deadlineAt.getTime() - 7 * 864e5);
  return {
    id: randomUUID(),
    projectId,
    userId,
    amountCents: STAKE_AMOUNT_CENTS,
    deadlineDays: 7,
    deadlineAt: iso(deadlineAt),
    status,
    demoUrl: null,
    paidAt: iso(created),
    shippedAt: null,
    refundedAt: null,
    createdAt: iso(created),
  };
}

function build() {
  const users: UserPublic[] = [];
  const projects: ProjectSummary[] = [];
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  const seedUserId = randomUUID();
  const now = new Date("2026-11-28T10:00:00.000Z");

  for (const login of LOGINS) {
    const isSeed = login === SEED_GITHUB_LOGIN;
    const id = isSeed ? seedUserId : randomUUID();
    users.push({
      id,
      login,
      name: isSeed ? "Solomon" : login.replace(/_/g, " "),
      avatarUrl: avatarFor(login),
      isSeed,
      verified: rand() > 0.3,
    });
  }

  let revivingCount = 0;
  let shippedCount = 0;
  let potCents = 0;

  for (const user of users) {
    nodes.push({
      id: `u:${user.id}`,
      kind: "user",
      label: `@${user.login}`,
      userId: user.id,
      projectId: null,
      avatarUrl: user.avatarUrl,
      stage: null,
      oneLiner: null,
      isSeed: user.isSeed,
      reviving: false,
      deadlineAt: null,
      val: user.isSeed ? 4 : 2.5,
    });

    const projectCount =
      user.isSeed ? 5 : rand() > 0.15 ? Math.floor(rand() * 3) + 1 : 0;

    for (let i = 0; i < projectCount; i++) {
      const id = randomUUID();
      const stage = pick(STAGES);
      const selected = i < 3;
      const title = `${pick(TITLES)}-${user.login.slice(0, 4)}`;
      const isReviving = selected && !user.isSeed && rand() < 0.08 && revivingCount < 12;
      let activeStake: StakeSummary | null = null;
      let reviving = false;
      let deadlineAt: string | null = null;

      if (isReviving) {
        const deadline = new Date(now.getTime() + (2 + rand() * 10) * 864e5);
        activeStake = makeStake(id, user.id, deadline, "active");
        reviving = true;
        deadlineAt = activeStake.deadlineAt;
        revivingCount++;
      } else if (stage === "shipped" && rand() > 0.5) {
        shippedCount++;
      }

      const summary: ProjectSummary = {
        id,
        userId: user.id,
        ownerLogin: user.login,
        source: rand() > 0.85 ? "unpushed" : "github",
        repoFullName: rand() > 0.85 ? null : `${user.login}/${title}`,
        title,
        url: `https://github.com/${user.login}/${title}`,
        purpose: "Fixture project for Halfbuilt wall demo.",
        oneLiner: pick(ONE_LINERS),
        stage,
        percentBuilt: Math.floor(rand() * 80) + 10,
        tags: ["fixture", stage],
        stack: pick([["typescript"], ["rust"], ["python"], ["go"], ["nextjs", "postgres"]]),
        pushedAt: iso(new Date(now.getTime() - rand() * 200 * 864e5)),
        stars: Math.floor(rand() * 40),
        selected,
        confession: rand() > 0.7 ? "Life happened." : null,
        scanStatus: "reviewed",
        isSeed: user.isSeed,
        activeStake,
      };
      projects.push(summary);

      if (selected) {
        nodes.push({
          id: `p:${id}`,
          kind: "project",
          label: title,
          userId: user.id,
          projectId: id,
          avatarUrl: null,
          stage,
          oneLiner: summary.oneLiner,
          isSeed: user.isSeed,
          reviving,
          deadlineAt,
          val: reviving ? 6 : stage === "shipped" ? 5 : 4,
        });
        links.push({
          id: `owns:${user.id}:${id}`,
          source: `u:${user.id}`,
          target: `p:${id}`,
          kind: "owns",
          label: null,
        });
      }
    }
  }

  const projectNodes = nodes.filter((n) => n.kind === "project");
  const twinCount = Math.min(85, Math.floor(projectNodes.length * 0.35));
  const usedPairs = new Set<string>();

  for (let i = 0; i < twinCount; i++) {
    const a = pick(projectNodes);
    const b = pick(projectNodes);
    if (a.id === b.id) continue;
    const key = [a.id, b.id].sort().join("|");
    if (usedPairs.has(key)) continue;
    usedPairs.add(key);
    let label = pick(TWIN_LABELS);
    if (words(label) > 6) label = label.split(" ").slice(0, 6).join(" ");
    links.push({
      id: `twin:${a.projectId}:${b.projectId}`,
      source: a.id,
      target: b.id,
      kind: "twin",
      label,
    });
  }

  const realBuilders = users.filter((u) => !u.isSeed && projects.some((p) => p.userId === u.id)).length;
  const seedBuilders = 1;
  potCents = 2500 + Math.floor(rand() * 4000);

  const stats = {
    realBuilders,
    seedBuilders,
    projects: projects.filter((p) => p.selected).length,
    reviving: revivingCount,
    shipped: shippedCount,
    potCents,
  };

  const graph = { nodes, links, stats };

  const spotlight: SpotlightItem[] = [];
  const eventKinds: SpotlightItem["kind"][] = [
    "join",
    "scan_done",
    "stake_active",
    "shipped",
    "refunded",
  ];

  const sampleUsers = users.filter((u) => !u.isSeed).slice(0, 12);
  for (let i = 0; i < 10; i++) {
    const user = sampleUsers[i] ?? pick(users);
    const userProjects = projects.filter((p) => p.userId === user.id && p.selected);
    const project = userProjects[0] ?? null;
    const kind = eventKinds[i % eventKinds.length]!;
    const at = new Date(now.getTime() - i * 45_000);
    const twinLabels = links
      .filter((l) => l.kind === "twin" && project && (l.source === `p:${project.id}` || l.target === `p:${project.id}`))
      .map((l) => l.label)
      .filter((x): x is string => Boolean(x))
      .slice(0, 4);

    let stake: StakeSummary | null = null;
    if (kind === "stake_active" && project?.activeStake) stake = project.activeStake;
    if (kind === "shipped" && project) {
      stake = makeStake(project.id, user.id, new Date(now.getTime() + 3 * 864e5), "shipped");
      stake.shippedAt = iso(at);
    }
    if (kind === "refunded" && project) {
      stake = makeStake(project.id, user.id, new Date(now.getTime() - 864e5), "refunded");
      stake.refundedAt = iso(at);
    }

    spotlight.push({
      eventId: randomUUID(),
      kind,
      at: iso(at),
      user,
      project: kind === "join" ? null : project,
      twinLabels,
      stake,
    });
  }

  const reviving = projects
    .filter((p) => p.activeStake?.status === "active")
    .map((p) => ({
      stake: p.activeStake!,
      project: p,
      user: users.find((u) => u.id === p.userId)!,
    }))
    .sort((a, b) => a.stake.deadlineAt.localeCompare(b.stake.deadlineAt));

  const wall = { stats, spotlight, reviving };

  return { graph, wall };
}

const { graph, wall } = build();

const graphParsed = GraphResponse.parse(graph);
const wallParsed = WallResponse.parse(wall);

writeFileSync(join(__dir, "graph.json"), JSON.stringify(graphParsed, null, 2));
writeFileSync(join(__dir, "wall.json"), JSON.stringify(wallParsed, null, 2));

console.log("Validated GraphResponse:", {
  nodes: graphParsed.nodes.length,
  links: graphParsed.links.length,
  stats: graphParsed.stats,
});
console.log("Validated WallResponse:", {
  spotlight: wallParsed.spotlight.length,
  reviving: wallParsed.reviving.length,
  stats: wallParsed.stats,
});