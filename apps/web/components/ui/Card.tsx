export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`sk-card rounded-[var(--radius-sk)] border-[3px] border-ink bg-panel p-5 shadow-[var(--shadow-sk)] ${className}`}
    >
      {children}
    </div>
  );
}