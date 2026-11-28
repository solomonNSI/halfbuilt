export function TermWindow({
  file,
  tag,
  children,
  className = "",
  bodyClassName = "p-6 md:p-8",
}: {
  file: string;
  tag?: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`border border-line bg-panel text-fg shadow-[6px_6px_0_#1b2016] ${className}`}>
      <header className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <span className="size-2.5 shrink-0 bg-fg" aria-hidden />
        <span className="font-mono text-xl lowercase tracking-tight text-fg">{file}</span>
        {tag ? (
          <span className="ml-auto font-mono text-lg uppercase tracking-[0.18em] text-muted">{tag}</span>
        ) : null}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function Kicker({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`font-mono text-2xl uppercase tracking-[0.14em] text-muted ${className}`}>
      <span className="text-accent">/// </span>
      {children}
    </p>
  );
}

export const DISPLAY =
  "font-[family-name:var(--font-display)] font-black uppercase leading-[0.9] tracking-[-0.03em]";
