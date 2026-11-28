"use client";

import type { Plan, UserPublic } from "@halfbuilt/shared";
import { ELITE_PRICE_CENTS, PLAN_PERKS, PRO_PRICE_CENTS, planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { TopNav } from "@/components/ui/TopNav";
import { api, ApiRequestError } from "@/lib/api";

const euros = (cents: number) => `€${(cents / 100).toFixed(0)}`;

export function PlansScreen() {
  const search = useSearchParams();
  const checkoutId = search.get("checkout");
  const [user, setUser] = useState<UserPublic | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (!cancelled) setUser(me.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!checkoutId || !ready) return;
    let cancelled = false;
    let tries = 0;
    const tick = async () => {
      try {
        const res = await api.planCheckout(checkoutId);
        if (cancelled) return;
        if (res.status === "paid") {
          setUser((current) => (current ? { ...current, plan: res.plan } : current));
          setNotice(`${res.plan === "elite" ? "Elite" : "Pro"} is on. Mollie marked the payment paid.`);
          return;
        }
        if (res.status === "failed") {
          setError("Mollie did not take the payment.");
          return;
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not confirm the payment");
        return;
      }
      tries += 1;
      if (!cancelled && tries < 8) window.setTimeout(() => void tick(), 2000);
    };
    void tick();
    return () => {
      cancelled = true;
    };
  }, [checkoutId, ready]);

  async function pay(target: "pro" | "elite") {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createPlanCheckout({ plan: target });
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not open Mollie");
      setBusy(false);
    }
  }

  const plan: Plan = user?.plan ?? "free";

  function upgradeAction(target: "pro" | "elite", cents: number) {
    if (user && plan === target) return <p className="text-sm text-muted">This is you.</p>;
    if (user && planCovers(plan, target)) return <p className="text-sm text-muted">Included.</p>;
    if (!user) {
      return (
        <Link href="/" className="join-link">
          Join to upgrade
        </Link>
      );
    }
    return (
      <button type="button" className="join-link" disabled={busy} onClick={() => void pay(target)}>
        {busy ? "Opening Mollie…" : `Pay ${euros(cents)} with Mollie`}
      </button>
    );
  }

  return (
    <main className="sk-page mx-auto min-h-screen w-full max-w-6xl py-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <TopNav user={user} />
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Plans</p>
      <h1 className="sk-section-head mt-2">
        Free to look. <span className="sk-lime">Pro</span> to go further.
      </h1>
      <p className="sk-prose-muted mt-3 max-w-xl">
        Joining is free. Pro is how you message people. Elite connects ChatGPT and the work that never became a repo. The €5 stake is still the bet that you finish.
      </p>
      {notice ? <p className="mt-4 text-sm text-fg">{notice}</p> : null}
      {error ? <p className="sk-error mt-4">{error}</p> : null}

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <PlanCard
          name="Free"
          price="€0"
          current={plan === "free"}
          lines={[
            "Join the network and see your twins",
            "Public repos only",
            PLAN_PERKS.free.modelLabel,
            `${PLAN_PERKS.free.repos} repos on the next scan`,
            `${PLAN_PERKS.free.graphSlots} projects on the graph`,
          ]}
          action={user && plan === "free" ? <p className="text-sm text-muted">This is you.</p> : null}
        />
        <PlanCard
          name="Pro"
          price={euros(PRO_PRICE_CENTS)}
          current={plan === "pro"}
          lines={[
            "Message people in the room",
            "Add private repos",
            PLAN_PERKS.pro.modelLabel,
            `${PLAN_PERKS.pro.repos} repos on the next scan`,
            `${PLAN_PERKS.pro.graphSlots} projects on the graph`,
            `${PLAN_PERKS.pro.messages}-line chats`,
          ]}
          action={upgradeAction("pro", PRO_PRICE_CENTS)}
        />
        <PlanCard
          name="Elite"
          price={euros(ELITE_PRICE_CENTS)}
          current={plan === "elite"}
          lines={[
            "Connect ChatGPT",
            "Halfbuilts that never hit GitHub",
            "Message people, private repos, the deep model",
          ]}
          action={upgradeAction("elite", ELITE_PRICE_CENTS)}
        />
      </div>
      <p className="mt-6 text-xs text-muted">Mollie test checkout. Choose Paid. The stake refund is a different payment.</p>
    </main>
  );
}

function PlanCard({
  name,
  price,
  current,
  lines,
  action,
}: {
  name: string;
  price: string;
  current: boolean;
  lines: string[];
  action: ReactNode;
}) {
  return (
    <article className="sk-terminal">
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          {name.toLowerCase()}
        </span>
        <span className="panel-head-tag">{current ? "YOURS" : price}</span>
      </div>
      <div className="panel-inner">
        <p className="font-[family-name:var(--font-display)] text-4xl font-black">{price}</p>
        <ul className="mt-4 space-y-2 text-sm text-fg">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="mt-6">{action}</div>
      </div>
    </article>
  );
}
