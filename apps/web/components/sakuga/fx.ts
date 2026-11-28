type SakugaPalette = {
  P?: Record<string, unknown>;
};

export function applyPitchPalette(): boolean {
  if (typeof window === "undefined" || !window.SakugaFX) return false;
  const fx = window.SakugaFX as typeof window.SakugaFX & SakugaPalette;
  if (!fx.P) return false;
  Object.assign(fx.P, {
    fill: "#f0f1e9",
    shade: "#849859",
    line: "#c3fa36",
    accent: "#c3fa36",
    ink: "#0b0d0b",
    sfx: ["#c3fa36", "#0b0d0b"],
  });
  return true;
}

function reducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function viewportScale(): number {
  if (typeof window === "undefined") return 1;
  const w = window.innerWidth;
  if (w <= 430) return 0.62;
  if (w <= 768) return 0.82;
  return 1;
}

function centerOf(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function fxBurstAt(el: HTMLElement, opts?: { r?: number }): void {
  if (reducedMotion() || !window.SakugaFX) return;
  const { x, y } = centerOf(el);
  const scale = viewportScale();
  const baseR = opts?.r ?? 56;
  window.SakugaFX.burst(x, y, { ...opts, r: Math.round(baseR * scale) });
}

export function fxPuffAt(el: HTMLElement): void {
  if (reducedMotion() || !window.SakugaFX) return;
  const { x, y } = centerOf(el);
  window.SakugaFX.puff(x, y, { n: 3, size: 12 });
}

export function fxSfxAt(
  el: HTMLElement,
  name: "don" | "pon" | "kachi" | "zuza" | "gogo" | "shu",
): void {
  if (reducedMotion() || !window.SakugaFX) return;
  const { x, y } = centerOf(el);
  const size = Math.round(28 * viewportScale());
  window.SakugaFX.sfx(name, x, y, { size });
}