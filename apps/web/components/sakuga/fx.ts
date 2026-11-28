function reducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function centerOf(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function fxBurstAt(el: HTMLElement, opts?: { r?: number }): void {
  if (reducedMotion() || !window.SakugaFX) return;
  const { x, y } = centerOf(el);
  window.SakugaFX.burst(x, y, opts);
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
  window.SakugaFX.sfx(name, x, y, { size: 28 });
}