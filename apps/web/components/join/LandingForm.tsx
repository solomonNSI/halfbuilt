"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

export function LandingForm() {
  const router = useRouter();
  const inputRef = useRef<SakugaInputElement>(null);
  const buttonRef = useRef<SakugaButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [existingLogin, setExistingLogin] = useState<string | null>(null);

  useEffect(() => {
    api
      .me()
      .then((me) => setExistingLogin(me.user.login))
      .catch(() => setExistingLogin(null));
  }, []);

  async function handleJoin() {
    const trimmed = (inputRef.current?.value ?? "").trim();
    if (!trimmed) return;

    setError(null);
    setBusy(true);
    try {
      await api.join({ githubUsername: trimmed });
      const btn = buttonRef.current;
      btn?.done();
      if (btn) {
        fxBurstAt(btn, { r: 72 });
        fxSfxAt(btn, "don");
      }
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
    <>
      <SakugaScripts names={["button", "input"]} />

      <div className="flex w-full flex-col gap-6">
        {existingLogin ? (
          <Link href="/me" className="sk-link text-lg">
            Continue as @{existingLogin} →
          </Link>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleJoin();
          }}
        >
          <sakuga-input
            ref={inputRef}
            label="GitHub username"
            placeholder="your GitHub username"
            type="text"
            disabled={busy}
          />
          <div className="mt-4">
            <sakuga-button ref={buttonRef} type="submit" disabled={busy}>
              {busy ? "Finding…" : "Find my twins"}
            </sakuga-button>
          </div>
        </form>

        {error ? <p className="font-semibold italic text-reviving">{error}</p> : null}

        <p className="text-sm text-muted">
          Public repos, READMEs only. Nothing stored but a summary.{" "}
          <Link href="/wall" className="sk-link text-sm">
            Watch the wall →
          </Link>
        </p>
      </div>
    </>
  );
}