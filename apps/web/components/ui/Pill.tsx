import type { Stage } from "@halfbuilt/shared";

type PillVariant = Stage | "seed" | "reviving" | "default" | "muted";

const variantClass: Record<PillVariant, string> = {
  idea: "border-line bg-transparent text-muted",
  mvp: "border-line bg-transparent text-fg",
  stalled: "border-line bg-transparent text-muted",
  shipped: "border-line bg-transparent text-fg",
  seed: "border-line bg-transparent text-muted",
  reviving:
    "border-line bg-transparent text-fg gap-1.5 before:inline-block before:h-1.5 before:w-1.5 before:shrink-0 before:bg-accent before:content-['']",
  default: "border-line bg-transparent text-fg",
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
      className={`inline-flex items-center border px-2 py-0.5 text-xs font-medium normal-case ${variantClass[variant]} ${className}`}
    >
      {children}
    </span>
  );
}