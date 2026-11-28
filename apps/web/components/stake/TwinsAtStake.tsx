"use client";

import type { TwinAtStake } from "@halfbuilt/shared";
import { SkCard } from "@/components/sakuga/SkCard";
import { Avatar } from "@/components/ui/Avatar";

function takerLogin(twins: TwinAtStake[]): string | null {
  const shipped = twins.find((twin) => twin.shipped);
  const taker = shipped ?? twins[0];
  return taker ? taker.user.login : null;
}

/** Who takes the €5 if this stake misses, plus the test-mode skip. */
export function TwinsAtStake({
  twins,
  busy,
  error,
  onRehearse,
}: {
  twins: TwinAtStake[];
  busy: boolean;
  error: string | null;
  onRehearse: () => void;
}) {
  const login = takerLogin(twins);

  return (
    <SkCard className="w-full max-w-full" filename="twins.at.stake">
      <div className="flex flex-col gap-4">
        {login ? (
          <p className="sk-display max-w-full break-words text-[clamp(1.35rem,5vw,1.9rem)]">
            If you miss, <span className="text-accent">@{login}</span> takes your €5.
          </p>
        ) : (
          <p className="font-mono text-sm text-muted">No twins yet — miss and it goes to the room pot.</p>
        )}
        {twins.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {twins.map((twin) => (
              <li key={twin.project.id} className="flex min-w-0 items-start gap-3 border border-line bg-bg px-3 py-2">
                <Avatar src={twin.user.avatarUrl} login={twin.user.login} size="sm" />
                <div className="min-w-0">
                  <p className="break-all font-mono text-sm text-fg">@{twin.user.login}</p>
                  <p className="break-words font-mono text-sm text-muted">{twin.project.title}</p>
                  <p className="break-words text-sm text-fg">{twin.label}</p>
                  {twin.shipped ? (
                    <p className="mt-1 font-mono text-xs uppercase tracking-[0.12em] text-accent">already shipped</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={onRehearse}
          className="w-fit max-w-full text-left font-mono text-sm text-muted opacity-60 underline decoration-line underline-offset-4 hover:opacity-100 disabled:opacity-40"
        >
          Rehearse the other ending → skip to missed deadline
        </button>
        {error ? <p className="font-mono text-sm text-accent">{error}</p> : null}
      </div>
    </SkCard>
  );
}
