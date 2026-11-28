"use client";

import Script from "next/script";
import { useEffect } from "react";
import { applyPitchPalette } from "@/components/sakuga/fx";

const SAKUGA_SCRIPTS = [
  "button",
  "toggle",
  "checkbox",
  "input",
  "progress",
  "toast",
] as const;

export type SakugaScriptName = (typeof SAKUGA_SCRIPTS)[number];

export function SakugaPaletteBoot() {
  useEffect(() => {
    if (applyPitchPalette()) return;
    const id = window.setInterval(() => {
      if (applyPitchPalette()) window.clearInterval(id);
    }, 40);
    return () => window.clearInterval(id);
  }, []);
  return null;
}

export function SakugaScripts({
  names,
  paletteBoot = true,
}: {
  names: readonly SakugaScriptName[];
  paletteBoot?: boolean;
}) {
  const ordered = SAKUGA_SCRIPTS.filter((n) => names.includes(n));
  return (
    <>
      {paletteBoot ? <SakugaPaletteBoot /> : null}
      {ordered.map((name) => (
        <Script
          key={name}
          src={`/sakuga-vfx/${name}.js`}
          strategy="afterInteractive"
          onLoad={() => {
            applyPitchPalette();
          }}
        />
      ))}
    </>
  );
}