type Pt = { x: number; y: number };
type EnterWord = "don" | "pon" | "kachi";

type PitchPalette = {
  fill: string;
  shade: string;
  line: string;
  accent: string;
  ink: string;
  sfx: string[];
};

const PITCH_PALETTE: PitchPalette = {
  fill: "#f0f1e9",
  shade: "#849859",
  line: "#c3fa36",
  accent: "#c3fa36",
  ink: "#0b0d0b",
  sfx: ["#c3fa36", "#0b0d0b"],
};

export function motionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Lime-on-black effect palette. Safe to call more than once. */
export function paintSakugaPitch(): void {
  if (typeof window === "undefined" || !window.SakugaFX) return;
  const palette = (window.SakugaFX as SakugaFXApi & { P?: PitchPalette }).P;
  if (!palette) return;
  Object.assign(palette, PITCH_PALETTE);
}

function fxApi(): SakugaFXApi | null {
  paintSakugaPitch();
  if (!motionAllowed()) return null;
  return window.SakugaFX ?? null;
}

export function sakugaReady(): boolean {
  return fxApi() !== null;
}

/** New spotlight: burst + puff clouds + lettering, sized for the projector. */
export function playEnter(origin: Pt, stamp: Pt, word: EnterWord): void {
  const fx = fxApi();
  if (!fx) return;
  const big = word === "don";
  fx.burst(origin.x, origin.y, { r: big ? 190 : word === "pon" ? 155 : 130 });
  fx.puff(origin.x - 100, origin.y + 28, { n: 8, size: big ? 64 : 50 });
  fx.puff(origin.x + 110, origin.y + 8, { n: 7, size: big ? 56 : 44 });
  fx.sfx(word, stamp.x, stamp.y, { size: big ? 250 : 200 });
}

/** Idle reviving card: impact without a second sound-effect word. */
export function playSoftImpact(origin: Pt): void {
  const fx = fxApi();
  if (!fx) return;
  fx.burst(origin.x, origin.y, { r: 145 });
  fx.puff(origin.x - 80, origin.y + 20, { n: 6, size: 48 });
  fx.puff(origin.x + 90, origin.y + 6, { n: 5, size: 42 });
}

export function playLeave(at: Pt): void {
  const fx = fxApi();
  if (!fx) return;
  fx.puff(at.x, at.y, { n: 6, size: 52 });
  fx.sfx("zuza", at.x, at.y, { size: 210 });
}

export function playGogo(at: Pt): void {
  const fx = fxApi();
  if (!fx) return;
  fx.sfx("gogo", at.x, at.y, { size: 150 });
}

export function playPon(at: Pt, scale: "wall" | "small"): void {
  const fx = fxApi();
  if (!fx) return;
  const wall = scale === "wall";
  fx.burst(at.x, at.y, { r: wall ? 120 : 72 });
  fx.puff(at.x + (wall ? 16 : 8), at.y + 10, { n: wall ? 6 : 4, size: wall ? 40 : 24 });
  fx.sfx("pon", at.x + (wall ? 110 : 52), at.y - (wall ? 36 : 18), {
    size: wall ? 180 : 96,
  });
}
