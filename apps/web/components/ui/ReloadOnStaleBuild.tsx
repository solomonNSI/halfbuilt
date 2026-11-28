"use client";

import { useEffect } from "react";

const STALE_CHUNK = /chunk|dynamically imported module|importing a module script failed/i;
const GUARD_KEY = "hb-stale-reload-at";

/** After a deploy, tabs opened on the old build can't fetch its chunks; reload once instead of showing an error page. */
export function ReloadOnStaleBuild() {
  useEffect(() => {
    const reloadOnce = (message: string) => {
      if (!STALE_CHUNK.test(message)) return;
      const last = Number(sessionStorage.getItem(GUARD_KEY) ?? 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem(GUARD_KEY, String(Date.now()));
      window.location.reload();
    };
    const onError = (e: ErrorEvent) => reloadOnce(`${e.message} ${e.error?.name ?? ""}`);
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason as { name?: string; message?: string } | undefined;
      reloadOnce(`${reason?.name ?? ""} ${reason?.message ?? String(e.reason)}`);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
