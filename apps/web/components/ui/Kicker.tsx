export function Kicker({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const text = typeof children === "string" ? children : null;
  const body =
    text && text.trimStart().startsWith("///") ? (
      <>
        <span className="sk-kicker-mark">///</span>
        {text.trimStart().slice(3).trimStart()}
      </>
    ) : (
      children
    );

  return <p className={`sk-kicker ${className}`}>{body}</p>;
}