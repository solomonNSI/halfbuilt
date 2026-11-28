"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/** Quiet headcount. Renders nothing until the count is known. */
export function RoomCount({ className }: { className?: string }) {
  const [users, setUsers] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      api
        .room()
        .then((res) => {
          if (!cancelled) setUsers(res.users);
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  if (users === null) return null;
  return <span className={className}>{users === 1 ? "1 person" : `${users} people`}</span>;
}
