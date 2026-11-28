"use client";

import type { UserPublic } from "@halfbuilt/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { RoomCount } from "@/components/ui/RoomCount";

type TopNavProps = {
  user?: UserPublic | null;
  onLogout?: () => void;
  minimal?: boolean;
};

const LINKS = [
  {
    href: "/me",
    label: "Me",
    external: false,
    match: (p: string) => p === "/me" || p.startsWith("/p/") || p.startsWith("/stake/"),
  },
  { href: "/graph", label: "Graph", external: false, match: (p: string) => p.startsWith("/graph") },
  { href: "/plans", label: "Plans", external: false, match: (p: string) => p.startsWith("/plans") },
  { href: "/pitch", label: "Pitch", external: true, match: () => false },
] as const;

export function TopNav({ user, onLogout, minimal = false }: TopNavProps) {
  const pathname = usePathname() ?? "";

  return (
    <nav className="top-nav -mx-[max(1.25rem,env(safe-area-inset-left))] mb-6 w-[calc(100%+2*max(1.25rem,env(safe-area-inset-left)))] max-w-[100vw] sm:-mx-0 sm:mb-8 sm:w-full">
      <Link href="/" className="top-nav-brand">
        <span className="top-nav-logo" aria-hidden>
          H
        </span>
        {!minimal ? <span className="hidden sm:inline">Halfbuilt</span> : null}
      </Link>

      {!minimal ? (
        <div className="top-nav-scroll">
          {LINKS.map((link) => {
            const active = link.match(pathname);
            const className = `top-nav-link${active ? " top-nav-link-active" : ""}`;
            if (link.external) {
              return (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className={className}>
                  {link.label} ↗
                </a>
              );
            }
            return (
              <Link key={link.href} href={link.href} className={className}>
                {link.label}
              </Link>
            );
          })}
        </div>
      ) : (
        <span className="text-sm text-muted">Join</span>
      )}

      {!minimal ? (
        <span className="top-nav-count">
          <RoomCount />
        </span>
      ) : null}

      {user ? (
        <div className="top-nav-user">
          {!minimal ? <NotificationBell user={user} /> : null}
          <span className="hidden max-w-[7rem] truncate text-muted sm:inline">@{user.login}</span>
          {onLogout ? (
            <button type="button" className="sk-link-muted" onClick={() => onLogout()}>
              Log out
            </button>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}