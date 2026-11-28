import type { Stage } from "@halfbuilt/shared";

type PillVariant = Stage | "seed" | "reviving" | "default" | "muted";

const variantClass: Record<PillVariant, string> = {
  idea: "border-line bg-bg text-muted",
  mvp: "border-accent/70 bg-accent/10 text-accent",
  stalled: "border-soft bg-bg text-muted",
  shipped: "border-line bg-panel text-fg",
  seed: "border-line bg-panel text-muted",
  reviving: "border-accent bg-accent/15 text-accent font-bold",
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
      className={`inline-flex items-center border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${variantClass[variant]} ${className}`}
    >
      {children}
    </span>
  );
}