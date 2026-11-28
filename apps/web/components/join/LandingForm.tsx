"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";

export function LandingForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [existingLogin, setExistingLogin] = useState<string | null>(null);

  useEffect(() => {
    api
      .me()
      .then((me) => setExistingLogin(me.user.login))
      .catch(() => setExistingLogin(null));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) return;

    setError(null);
    setBusy(true);
    try {
      await api.join({ githubUsername: trimmed });
      router.push("/join");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.code === "GITHUB_USER_NOT_FOUND") {
          setError(`No GitHub user called ${trimmed}`);
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full max-w-xl flex-col gap-6">
      {existingLogin ? (
        <Link
          href="/me"
          className="inline-flex items-center gap-2 text-lg text-accent hover:underline"
        >
          Continue as @{existingLogin} →
        </Link>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 sm:flex-row sm:items-stretch">
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="your GitHub username"
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          className="min-h-14 flex-1 rounded-xl border border-line bg-panel px-5 text-xl text-fg placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !username.trim()}
          className="min-h-14 shrink-0 rounded-xl bg-accent px-8 text-lg font-semibold text-bg disabled:opacity-40"
        >
          {busy ? "Finding…" : "Find my twins"}
        </button>
      </form>

      {error ? <p className="text-reviving">{error}</p> : null}

      <p className="text-sm text-muted">
        Public repos, READMEs only. Nothing stored but a summary.{" "}
        <Link href="/wall" className="text-accent hover:underline">
          Watch the wall →
        </Link>
      </p>
    </div>
  );
}