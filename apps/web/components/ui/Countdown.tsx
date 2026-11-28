"use client";

import { useEffect, useState } from "react";

export function formatTimeLeft(deadlineAt: string, now = Date.now()): string {
  const end = new Date(deadlineAt).getTime();
  const ms = Math.max(0, end - now);
  const totalHours = Math.floor(ms / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h left`;
  const minutes = Math.floor(ms / (1000 * 60));
  return minutes > 0 ? `${minutes}m left` : "ending soon";
}

export function Countdown({ deadlineAt, prefix }: { deadlineAt: string; prefix?: string }) {
  const [text, setText] = useState(() => formatTimeLeft(deadlineAt));

  useEffect(() => {
    const tick = () => setText(formatTimeLeft(deadlineAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadlineAt]);

  return (
    <span className="text-sm font-bold italic text-pink">
      {prefix ? `${prefix} · ` : ""}
      {text}
    </span>
  );
}