export function SkCard({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <article
      className={`sk-card rounded-[var(--radius-sk)] border-[3px] border-ink bg-panel p-5 shadow-[var(--shadow-sk)] ${className}`}
      style={style}
    >
      {children}
    </article>
  );
}