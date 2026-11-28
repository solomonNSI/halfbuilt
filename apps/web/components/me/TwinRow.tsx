import type { Twin } from "@halfbuilt/shared";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";

function stagePill(stage: Twin["mine"]["stage"]) {
  if (!stage) return null;
  return <Pill variant={stage}>{stage}</Pill>;
}

export function TwinRow({ twin }: { twin: Twin }) {
  const reviving = twin.theirs.activeStake?.status === "active";
  const theirStage = twin.theirs.stage;

  return (
    <article className="rounded-xl border border-line bg-panel p-5">
      <h3 className="text-lg font-semibold text-accent">{twin.label}</h3>
      {twin.whyTalk ? <p className="mt-1 text-sm text-muted">{twin.whyTalk}</p> : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Yours</p>
          <p className="mt-1 text-sm text-fg">
            <span className="font-medium">{twin.mine.title}</span>
            {twin.mine.purpose ? <span className="text-muted"> — {twin.mine.purpose}</span> : null}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Theirs</p>
          <p className="mt-1 text-sm text-fg">
            <span className="font-medium">
              {twin.theirOwner.login}/{twin.theirs.title}
            </span>
            {twin.theirs.purpose ? <span className="text-muted"> — {twin.theirs.purpose}</span> : null}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {stagePill(twin.mine.stage)}
        {theirStage ? stagePill(theirStage) : null}
        {twin.theirs.isSeed ? <Pill variant="seed">seed</Pill> : null}
        {reviving && twin.theirs.activeStake ? (
          <>
            <Pill variant="reviving">reviving</Pill>
            <Countdown deadlineAt={twin.theirs.activeStake.deadlineAt} />
          </>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Avatar src={twin.theirOwner.avatarUrl} login={twin.theirOwner.login} size="sm" />
        <Link
          href={`https://github.com/${twin.theirOwner.login}`}
          className="text-sm text-accent hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          @{twin.theirOwner.login}
        </Link>
        {twin.theirs.url ? (
          <Link href={twin.theirs.url} className="text-sm text-muted hover:text-fg" target="_blank" rel="noreferrer">
            repo →
          </Link>
        ) : null}
      </div>
    </article>
  );
}