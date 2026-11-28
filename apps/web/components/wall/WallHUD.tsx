import type { WallStats } from "@halfbuilt/shared";
import { SEED_GITHUB_LOGIN, SEED_REPO_COUNT } from "@halfbuilt/shared";

function euros(cents: number): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(
    cents / 100,
  );
}

export function WallHUD({ stats, fixture }: { stats: WallStats; fixture?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-8">
      <div className="flex items-start justify-between gap-6">
        <div>
          {fixture ? (
            <span className="mb-3 inline-block rounded border border-accent/40 bg-accent/10 px-3 py-1 text-sm font-medium uppercase tracking-wider text-accent">
              fixture data
            </span>
          ) : null}
          <p className="text-xl font-medium uppercase tracking-[0.2em] text-muted">real builders</p>
          <p className="font-mono text-[clamp(5rem,12vw,9rem)] font-bold leading-none tracking-tight text-fg">
            {stats.realBuilders}
          </p>
          <p className="mt-2 max-w-md text-lg text-muted">
            seeded: {SEED_REPO_COUNT} real repos by @{SEED_GITHUB_LOGIN}
          </p>
        </div>
        <SideStats stats={stats} />
      </div>
      <div className="flex items-end justify-between">
        <div className="text-2xl font-medium text-muted">join at</div>
        <p className="text-right font-mono text-4xl font-semibold tracking-tight text-accent md:text-5xl">
          halfbuilt.solomon.wtf
        </p>
      </div>
    </div>
  );
}

function SideStats({ stats }: { stats: WallStats }) {
  return (
    <StatCluster
      items={[
        { label: "reviving", value: String(stats.reviving) },
        { label: "shipped", value: String(stats.shipped) },
        { label: "pot", value: euros(stats.potCents) },
      ]}
    />
  );
}

function StatCluster({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="flex gap-10 text-right">
      {items.map((item) => (
        <div key={item.label}>
          <p className="text-sm font-medium uppercase tracking-[0.15em] text-muted">{item.label}</p>
          <p className="font-mono text-5xl font-bold text-fg">{item.value}</p>
        </div>
      ))}
    </div>
  );
}