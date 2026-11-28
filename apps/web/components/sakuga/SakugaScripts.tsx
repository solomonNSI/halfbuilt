"use client";

import Script from "next/script";

const SAKUGA_SCRIPTS = [
  "button",
  "toggle",
  "checkbox",
  "input",
  "progress",
  "toast",
] as const;

export type SakugaScriptName = (typeof SAKUGA_SCRIPTS)[number];

export function SakugaScripts({ names }: { names: readonly SakugaScriptName[] }) {
  const ordered = SAKUGA_SCRIPTS.filter((n) => names.includes(n));
  return (
    <>
      {ordered.map((name) => (
        <Script key={name} src={`/sakuga-vfx/${name}.js`} strategy="afterInteractive" />
      ))}
    </>
  );
}