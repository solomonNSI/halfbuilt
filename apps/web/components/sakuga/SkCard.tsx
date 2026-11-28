export function SkCard({
  children,
  className = "",
  style,
  id,
  filename,
  tag,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  filename?: string;
  tag?: string;
}) {
  const body = <div className="panel-inner">{children}</div>;

  if (!filename) {
    return (
      <article
        id={id}
        className={`sk-card sk-terminal max-w-full bg-panel shadow-[var(--shadow-sk)] ${className}`}
        style={style}
      >
        {children}
      </article>
    );
  }

  return (
    <article id={id} className={`sk-terminal max-w-full ${className}`} style={style}>
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          {filename}
        </span>
        {tag ? <span className="panel-head-tag">{tag}</span> : null}
      </div>
      {body}
    </article>
  );
}