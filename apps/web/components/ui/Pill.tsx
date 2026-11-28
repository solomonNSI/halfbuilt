import type { Stage } from "@halfbuilt/shared";

type PillVariant = Stage | "seed" | "reviving" | "default" | "muted";

const variantClass: Record<PillVariant, string> = {
  idea: "border-ink/30 bg-bg text-muted",
  mvp: "border-accent bg-accent/15 text-accent",
  stalled: "border-pink/50 bg-pink/10 text-reviving",
  shipped: "border-ink bg-ink/5 text-ink",
  seed: "border-line bg-panel text-muted",
  reviving: "border-pink bg-pink/15 text-pink font-bold",
  default: "border-ink bg-panel text-fg",
  muted: "border-line bg-transparent text-muted",
};

export function Pill({
  children,
  variant = "default",
  className = "",
}: {
  children: React.ReactNode;
  variant?: PillVariant;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border-2 px-2.5 py-0.5 text-[0.65rem] font-extrabold uppercase tracking-wide italic ${variantClass[variant]} ${className}`}
    >
      {children}
    </span>
  );
}