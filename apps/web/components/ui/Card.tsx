export function Card({
  children,
  className = "",
  filename,
  tag,
}: {
  children: React.ReactNode;
  className?: string;
  filename?: string;
  tag?: string;
}) {
  const inner = <div className={filename ? "panel-inner" : "p-4 sm:p-5"}>{children}</div>;

  if (!filename) {
    return (
      <div className={`sk-terminal max-w-full shadow-[var(--shadow-sk)] ${className}`}>{inner}</div>
    );
  }

  return (
    <div className={`sk-terminal max-w-full ${className}`}>
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          {filename}
        </span>
        {tag ? <span className="panel-head-tag">{tag}</span> : null}
      </div>
      {inner}
    </div>
  );
}