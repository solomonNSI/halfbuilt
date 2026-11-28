import type { Stage } from "@halfbuilt/shared";

type PillVariant = Stage | "seed" | "reviving" | "default" | "muted";

const variantClass: Record<PillVariant, string> = {
  idea: "border-line bg-panel text-muted",
  mvp: "border-accent/40 bg-accent/10 text-accent",
  stalled: "border-reviving/40 bg-reviving/10 text-reviving",
  shipped: "border-line bg-fg/10 text-fg",
  seed: "border-line bg-panel text-muted",
  reviving: "border-reviving/50 bg-reviving/15 text-reviving",
  default: "border-line bg-panel text-fg",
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
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ${variantClass[variant]} ${className}`}
    >
      {children}
    </span>
  );
}