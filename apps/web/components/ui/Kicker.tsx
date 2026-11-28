export function Kicker({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`sk-kicker ${className}`}>{children}</p>;
}