/** App theme color: derives readable text/contrast colors from one accent. */

export const DEFAULT_ACCENT = "#FF4F00"; // international orange
export const THEME_PRESETS: { name: string; color: string }[] = [
  { name: "International orange", color: "#FF4F00" },
  { name: "Blue", color: "#2563EB" },
  { name: "Teal", color: "#0D9488" },
  { name: "Green", color: "#16A34A" },
  { name: "Violet", color: "#7C3AED" },
  { name: "Rose", color: "#E11D48" },
  { name: "Slate", color: "#475569" },
];

type RGB = [number, number, number];
const KEY = "anysop.theme-accent";

export function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = ([r, g, b]: RGB) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

export function luminance([r, g, b]: RGB): number {
  const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text color to put ON the accent (buttons, selected tools): whichever of near-black / white reads better. */
export function onAccent(accent: RGB): string {
  return contrast(accent, [255, 255, 255]) >= contrast(accent, [17, 17, 17]) ? "#ffffff" : "#111111";
}

/** The accent adjusted (lightened on dark backgrounds, darkened on light ones) until it reaches `min` contrast as text. */
export function accentAsText(accent: RGB, bg: RGB, min = 4.5): string {
  const target: RGB = luminance(bg) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  let c = accent;
  for (let t = 0; t <= 1.0001 && contrast(c, bg) < min; t += 0.05) {
    c = [0, 1, 2].map((i) => accent[i] + (target[i] - accent[i]) * t) as RGB;
  }
  return toHex(c);
}

export function themeVars(accentHex: string): Record<string, string> {
  const a = parseHex(accentHex) ?? parseHex(DEFAULT_ACCENT)!;
  return {
    "--accent": toHex(a),
    "--on-accent": onAccent(a),
    "--accent-text-dark": accentAsText(a, [30, 30, 30]),
    "--accent-text-light": accentAsText(a, [255, 255, 255]),
  };
}

export function applyTheme(accentHex: string, root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(themeVars(accentHex))) root.style.setProperty(k, v);
}
export function loadAccent(): string {
  try { return localStorage.getItem(KEY) || DEFAULT_ACCENT; } catch { return DEFAULT_ACCENT; }
}
export function saveAccent(hex: string) {
  try { localStorage.setItem(KEY, hex); } catch { /* storage unavailable */ }
}
