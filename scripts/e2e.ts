import {
  ApiError,
  CreateStakeResponse,
  GraphResponse,
  HealthResponse,
  JoinResponse,
  MeResponse,
  PatchProjectResponse,
  ProjectDetailResponse,
  ScanStatusResponse,
  ShipStakeResponse,
  StakeDetailResponse,
  WallResponse,
} from "@halfbuilt/shared";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Schema<T> = {
  safeParse: (u: unknown) =>
    | { success: true; data: T }
    | { success: false; error: { issues: { message: string }[] } };
};

function parseArgs() {
  const a = process.argv.slice(2);
  const get = (f: string) => {
    const i = a.indexOf(f);
    return i >= 0 ? a[i + 1] : undefined;
  };
  const base = get("--base");
  if (!base) {
    console.error(
      "Usage: pnpm --filter @halfbuilt/api exec tsx ../../scripts/e2e.ts --base <url> [--api <host>] [--user login] [--cookie hb_session] [--stake uuid] [--ship uuid --demo-url url]",
    );
    process.exit(1);
  }
  return {
    base: base.replace(/\/$/, ""),
    api: (get("--api") ?? base).replace(/\/$/, ""),
    user: get("--user") ?? "octocat",
    cookie: get("--cookie"),
    stakeProjectId: get("--stake"),
    shipStakeId: get("--ship"),
    demoUrl: get("--demo-url"),
  };
}

type Row = { name: string; ok: boolean; ms: number };
let session = "";

function jar(res: Response) {
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const nv = raw.split(";")[0]?.trim();
    if (nv) session = session ? `${session}; ${nv}` : nv;
  }
}

const hdr = (override?: string | null): Record<string, string> => {
  const c = override ?? session;
  return c ? { cookie: c } : {};
};

async function json<T>(res: Response, schema: Schema<T>): Promise<T> {
  const p = schema.safeParse(await res.json());
  if (!p.success) throw new Error(`schema: ${p.error.issues.map((i) => i.message).join("; ")}`);
  return p.data;
}

async function get<T>(root: string, path: string, schema: Schema<T>) {
  const res = await fetch(`${root}${path}`, { headers: hdr() });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return json(res, schema);
}

async function send<T>(
  root: string,
  path: string,
  method: string,
  body: unknown,
  schema: Schema<T>,
  cookie?: string | null,
) {
  const res = await fetch(`${root}${path}`, {
    method,
    headers: { "content-type": "application/json", ...hdr(cookie) },
    body: JSON.stringify(body),
  });
  if (res.headers.getSetCookie?.().length) jar(res);
  if (!res.ok) {
    const err = ApiError.safeParse(await res.json().catch(() => ({})));
    if (err.success) throw new Error(`${res.status} ${err.data.error.code}`);
    throw new Error(`${res.status} ${path}`);
  }
  return json(res, schema);
}

async function step(name: string, fn: () => Promise<string | void>): Promise<Row> {
  const t0 = Date.now();
  try {
    const note = await fn();
    const ms = Date.now() - t0;
    console.log(`✓ ${name} (${ms}ms)${note ? ` — ${note}` : ""}`);
    return { name, ok: true, ms };
  } catch (e) {
    const ms = Date.now() - t0;
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`✗ ${name} (${ms}ms) — ${msg}`);
    return { name, ok: false, ms };
  }
}

async function main() {
  const c = parseArgs();
  const rows: Row[] = [];
  let projectId: string | undefined;

  rows.push(await step("GET /health", async () => { await get(c.api, "/health", HealthResponse); }));

  rows.push(
    await step("POST /api/join", async () => {
      const res = await fetch(`${c.base}/api/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ githubUsername: c.user }),
      });
      jar(res);
      if (!res.ok) throw new Error(String(res.status));
      const d = await json(res, JoinResponse);
      return `${d.user.login} verified=${d.user.verified}`;
    }),
  );

  rows.push(
    await step("poll /api/scan/status", async () => {
      const t0 = Date.now();
      for (let n = 0; n < 60; n++) {
        const s = await get(c.base, "/api/scan/status", ScanStatusResponse);
        console.log(`  … ${s.status} ${s.progress}% (${s.processed}/${s.total})${s.message ? ` — ${s.message}` : ""}`);
        if (s.status === "done" || s.status === "failed") {
          const sec = (Date.now() - t0) / 1e3;
          if (s.status === "failed") throw new Error(s.error ?? "failed");
          if (sec > 20) console.log(`  ⚠ ${sec.toFixed(1)}s (target ≤20s)`);
          return `${sec.toFixed(1)}s`;
        }
        await sleep(1000);
      }
      throw new Error("timeout 60s");
    }),
  );

  rows.push(
    await step("GET /api/me", async () => {
      const me = await get(c.base, "/api/me", MeResponse);
      if (!me.twins.length) console.log("  ⚠ 0 twins");
      projectId = me.projects.find((p) => p.selected)?.id;
      const top = me.twins.slice(0, 3).map((t) => t.label).join(", ");
      return `${me.projects.length} projects, ${me.projects.filter((p) => p.selected).length} selected, ${me.twins.length} twins [${top}]`;
    }),
  );

  rows.push(
    await step("GET /api/graph + /api/wall", async () => {
      const g = await get(c.base, "/api/graph", GraphResponse);
      const w = await get(c.base, "/api/wall", WallResponse);
      return `builders=${g.stats.realBuilders} projects=${g.stats.projects} reviving=${g.stats.reviving} spotlight=${w.spotlight.length}`;
    }),
  );

  rows.push(
    await step("GET/PATCH /api/projects/:id", async () => {
      if (!projectId) return "skip (no selected project)";
      await get(c.base, `/api/projects/${projectId}`, ProjectDetailResponse);
      await send(c.base, `/api/projects/${projectId}`, "PATCH", { confession: "e2e: testing" }, PatchProjectResponse);
      await send(c.base, `/api/projects/${projectId}`, "PATCH", { confession: null }, PatchProjectResponse);
      return projectId.slice(0, 8);
    }),
  );

  if (c.stakeProjectId) {
    if (c.cookie) {
      let stakeId = "";
      rows.push(
        await step("POST /api/stakes", async () => {
          const r = await send(c.base, "/api/stakes", "POST", { projectId: c.stakeProjectId, deadlineDays: 7 }, CreateStakeResponse, c.cookie);
          stakeId = r.stake.id;
          console.log(`  checkout: ${r.checkoutUrl}\n  stake: ${stakeId}`);
          return "created";
        }),
      );
      rows.push(
        await step("poll /api/stakes/:id", async () => {
          const end = Date.now() + 3e5;
          while (Date.now() < end) {
            const res = await fetch(`${c.base}/api/stakes/${stakeId}`, { headers: hdr(c.cookie) });
            const d = await json(res, StakeDetailResponse);
            console.log(`  … ${d.stake.status}`);
            if (d.stake.status !== "pending") {
              if (d.stake.status !== "active") throw new Error(`got ${d.stake.status}`);
              if (!d.report) throw new Error("report null");
              return "active";
            }
            await sleep(2000);
          }
          throw new Error("timeout 5m — mark Paid on Mollie test checkout");
        }),
      );
    } else {
      rows.push(
        await step("POST /api/stakes (unverified)", async () => {
          const res = await fetch(`${c.base}/api/stakes`, {
            method: "POST",
            headers: { "content-type": "application/json", ...hdr() },
            body: JSON.stringify({ projectId: c.stakeProjectId, deadlineDays: 7 }),
          });
          const err = await json(res, ApiError);
          if (res.status !== 403 || err.error.code !== "VERIFY_REQUIRED" || !err.error.verifyUrl) {
            throw new Error(`${res.status} ${err.error.code}`);
          }
          return "VERIFY_REQUIRED ok";
        }),
      );
    }
  }

  if (c.shipStakeId && c.demoUrl && c.cookie) {
    rows.push(
      await step("POST /api/stakes/:id/ship", async () => {
        const s = await send(c.base, `/api/stakes/${c.shipStakeId}/ship`, "POST", { demoUrl: c.demoUrl }, ShipStakeResponse, c.cookie);
        console.log(`  newPush=${s.checks.newPush} demoUrlOk=${s.checks.demoUrlOk} refundId=${s.refundId ?? "null"}`);
        if (s.stake.status === "refunded") return "refunded";
        if (s.stake.status === "shipped") {
          if (!s.refundId) console.log("  ⚠ shipped, no refundId");
          return "shipped";
        }
        throw new Error(`status ${s.stake.status}`);
      }),
    );
  }

  const w = Math.max(26, ...rows.map((r) => r.name.length));
  console.log("\n── summary ──");
  for (const r of rows) console.log(`${r.name.padEnd(w)}  ${r.ok ? "✓" : "✗"}  ${r.ms}ms`);
  if (rows.some((r) => !r.ok)) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});