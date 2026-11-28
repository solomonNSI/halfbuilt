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
  mockMode = false,
}: {
  twin: Twin;
  index?: number;
  className?: string;
  mockMode?: boolean;
}) {
  const reviving = twin.theirs.activeStake?.status === "active";
  const stakeHref = mockMode
    ? `/me?mock=1&stake=${encodeURIComponent(twin.mine.id)}`
    : `/me?stake=${encodeURIComponent(twin.mine.id)}`;

  return (
    <SkCard
      className={`sk-card-enter ${className}`}
      style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}
      filename="twin.match"
      tag="REVIEWER"
    >
      <h3 className="sk-display break-words text-[clamp(1.1rem,4vw,1.35rem)]">
        <span className="text-fg">{twin.label}</span>
      </h3>
      {twin.whyTalk ? (
        <p className="mt-2 text-sm leading-relaxed text-muted">{twin.whyTalk}</p>
      ) : null}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="border border-line bg-bg p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-accent">Yours</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            <span className="font-bold">{twin.mine.title}</span>
            {twin.mine.purpose ? <span className="text-muted"> — {twin.mine.purpose}</span> : null}
          </p>
          {twin.mine.stage ? (
            <div className="mt-2">
              <Pill variant={twin.mine.stage}>yours · {twin.mine.stage}</Pill>
            </div>
          ) : null}
        </div>
        <div className="border border-line bg-bg p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-soft">Theirs</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            <span className="font-bold break-all">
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

      <div className="mt-4">
        <Link href={stakeHref} className="join-link text-xs sm:text-sm">
          Revive your half →
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-line pt-4">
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
          <Link href={twin.theirs.url} className="text-sm font-bold text-muted hover:text-accent" target="_blank" rel="noreferrer">
            repo →
          </Link>
        ) : null}
      </div>
    </SkCard>
  );
}