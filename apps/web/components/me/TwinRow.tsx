import type { Twin } from "@halfbuilt/shared";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";
import { SkCard } from "@/components/sakuga/SkCard";

export function TwinRow({
  twin,
  index = 0,
  className = "",
}: {
  twin: Twin;
  index?: number;
  className?: string;
}) {
  const reviving = twin.theirs.activeStake?.status === "active";

  return (
    <SkCard
      className={`sk-card-enter ${className}`}
      style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}
    >
      <h3 className="sk-display text-2xl text-accent">{twin.label}</h3>
      {twin.whyTalk ? (
        <p className="mt-2 text-sm font-medium leading-relaxed text-muted">{twin.whyTalk}</p>
      ) : null}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border-2 border-line bg-bg/80 p-3">
          <p className="text-[0.65rem] font-extrabold uppercase tracking-widest text-accent">Yours</p>
          <p className="mt-1.5 text-sm text-fg">
            <span className="font-bold">{twin.mine.title}</span>
            {twin.mine.purpose ? <span className="text-muted"> — {twin.mine.purpose}</span> : null}
          </p>
          {twin.mine.stage ? (
            <div className="mt-2">
              <Pill variant={twin.mine.stage}>yours · {twin.mine.stage}</Pill>
            </div>
          ) : null}
        </div>
        <div className="rounded-xl border-2 border-line bg-bg/80 p-3">
          <p className="text-[0.65rem] font-extrabold uppercase tracking-widest text-pink">Theirs</p>
          <p className="mt-1.5 text-sm text-fg">
            <span className="font-bold">
              {twin.theirOwner.login}/{twin.theirs.title}
            </span>
            {twin.theirs.purpose ? <span className="text-muted"> — {twin.theirs.purpose}</span> : null}
          </p>
          {twin.theirs.stage ? (
            <div className="mt-2">
              <Pill variant={twin.theirs.stage}>theirs · {twin.theirs.stage}</Pill>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {twin.theirs.isSeed ? <Pill variant="seed">seed</Pill> : null}
        {reviving && twin.theirs.activeStake ? (
          <>
            <Pill variant="reviving">reviving</Pill>
            <Countdown deadlineAt={twin.theirs.activeStake.deadlineAt} />
          </>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-3 border-t-2 border-dashed border-line pt-4">
        <Avatar src={twin.theirOwner.avatarUrl} login={twin.theirOwner.login} size="sm" />
        <Link
          href={`https://github.com/${twin.theirOwner.login}`}
          className="sk-link text-sm"
          target="_blank"
          rel="noreferrer"
        >
          @{twin.theirOwner.login}
        </Link>
        {twin.theirs.url ? (
          <Link href={twin.theirs.url} className="text-sm font-bold italic text-muted hover:text-fg" target="_blank" rel="noreferrer">
            repo →
          </Link>
        ) : null}
      </div>
    </SkCard>
  );
}