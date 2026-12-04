import {
  DEFAULT_EXPORT, FONT_ROLES, IMAGE_ALIGNS, IMAGE_RADII, LAYOUTS, TEMPLATES,
  type ColorSet, type ExportOptions, type FontChoice,
} from "./options";
import { isValidFontName } from "./fonts";

/** Everything about an export except the accent (always the app theme) — safe to store as JSON. */
export type ExportSettings = Omit<ExportOptions, "accent" | "logo"> & {
  logo: { png: string; width: number; height: number } | null; // png as base64
};
export interface Preset { id: string; name: string; settings: ExportSettings }

export const PRESETS_KEY = "anysop.export-presets.v1";
export const LAST_KEY = "anysop.export-last.v3";
type Store = Pick<Storage, "getItem" | "setItem">;

export function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export const b64ToBytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function toSettings(o: ExportOptions): ExportSettings {
  const { accent: _accent, logo, ...rest } = o;
  return { ...rest, logo: logo ? { png: bytesToB64(logo.png), width: logo.width, height: logo.height } : null };
}

export function fromSettings(s: ExportSettings, accent: string): ExportOptions {
  const { logo, ...rest } = s;
  let bytes: Uint8Array | null = null;
  if (logo) { try { bytes = b64ToBytes(logo.png); } catch { bytes = null; } }
  return { ...rest, accent, logo: logo && bytes ? { png: bytes, width: logo.width, height: logo.height } : null };
}

const FAMILIES = ["sans", "serif", "mono", "custom"];
const COLOR_KEYS: (keyof ColorSet)[] = ["title", "headline", "subHeadline", "body"];
/** Colors saved before headline/sub-headline existed: Heading 1 → headline, Heading 2 → sub-headline. */
const LEGACY_COLOR_KEYS: Record<string, keyof ColorSet> = { h1: "headline", h2: "subHeadline" };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function fontChoice(raw: unknown, fallback: FontChoice): FontChoice {
  if (!isObj(raw)) return { ...fallback };
  const custom = typeof raw.custom === "string" && isValidFontName(raw.custom) ? raw.custom.trim() : "";
  const family = FAMILIES.includes(raw.family as string) ? (raw.family as FontChoice["family"]) : fallback.family;
  // a custom choice without a usable name (or an old Google Font choice) falls back to the default
  return family === "custom" && !custom ? { ...fallback } : { family, custom: family === "custom" ? custom : "" };
}

/** Accept anything that was stored (older versions, hand-edited, corrupt) and return complete, valid settings. */
export function normalizeSettings(raw: unknown): ExportSettings {
  const { accent: _a, logo: _l, ...base } = DEFAULT_EXPORT;
  const r = isObj(raw) ? raw : {};
  const colors: ExportSettings["colors"] = {};
  if (isObj(r.colors)) {
    const ok = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
    for (const [old, now] of Object.entries(LEGACY_COLOR_KEYS)) if (ok(r.colors[old])) colors[now] = r.colors[old];
    for (const k of COLOR_KEYS) if (ok(r.colors[k])) colors[k] = r.colors[k];
  }
  const rf = isObj(r.fonts) ? r.fonts : {};
  const fonts = Object.fromEntries(FONT_ROLES.map((role) => [role.id, fontChoice(rf[role.id], base.fonts[role.id])])) as ExportSettings["fonts"];
  const l = r.logo;
  const logo = isObj(l) && typeof l.png === "string" && l.png && typeof l.width === "number" && typeof l.height === "number" && l.width > 0 && l.height > 0
    ? { png: l.png, width: l.width, height: l.height } : null;
  return {
    template: TEMPLATES.some((t) => t.id === r.template) ? (r.template as ExportSettings["template"]) : base.template,
    fonts,
    layout: LAYOUTS.some((x) => x.id === r.layout) ? (r.layout as ExportSettings["layout"]) : base.layout,
    imageRadius: IMAGE_RADII.some((x) => x.id === r.imageRadius) ? (r.imageRadius as ExportSettings["imageRadius"]) : base.imageRadius,
    imageAlign: IMAGE_ALIGNS.some((x) => x.id === r.imageAlign) ? (r.imageAlign as ExportSettings["imageAlign"]) : base.imageAlign,
    pageSize: r.pageSize === "a4" || r.pageSize === "letter" ? r.pageSize : base.pageSize,
    footerText: typeof r.footerText === "string" ? r.footerText.slice(0, 200) : "",
    logo,
    showStepNumbers: typeof r.showStepNumbers === "boolean" ? r.showStepNumbers : base.showStepNumbers,
    colors,
  };
}

/** Order-independent comparison key: two settings that mean the same thing always produce the same string. */
export const settingsKey = (s: ExportSettings): string => JSON.stringify(normalizeSettings(s));

const defaultStore = (): Store | null => { try { return localStorage; } catch { return null; } };

export function loadPresets(store: Store | null = defaultStore()): Preset[] {
  try {
    const raw = JSON.parse(store?.getItem(PRESETS_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((p) => isObj(p) && typeof p.id === "string" && typeof p.name === "string" && p.name.trim())
      .map((p) => ({ id: p.id as string, name: (p.name as string).trim(), settings: normalizeSettings(p.settings) }));
  } catch { return []; }
}

/** False when storage refused the write (full or unavailable). */
export function savePresets(list: Preset[], store: Store | null = defaultStore()): boolean {
  try { if (!store) return false; store.setItem(PRESETS_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

export function loadLast(store: Store | null = defaultStore()): { presetId: string; settings: ExportSettings } {
  try {
    const raw = JSON.parse(store?.getItem(LAST_KEY) ?? "null");
    if (isObj(raw)) return { presetId: typeof raw.presetId === "string" ? raw.presetId : "", settings: normalizeSettings(raw.settings) };
  } catch { /* fall through */ }
  return { presetId: "", settings: normalizeSettings(null) };
}

export function saveLast(presetId: string, settings: ExportSettings, store: Store | null = defaultStore()): void {
  try { store?.setItem(LAST_KEY, JSON.stringify({ presetId, settings })); } catch { /* best effort */ }
}

export const cleanName = (n: string) => n.trim().replace(/\s+/g, " ").slice(0, 60);
export const nameTaken = (list: Preset[], name: string, exceptId = "") =>
  list.some((p) => p.id !== exceptId && p.name.toLowerCase() === cleanName(name).toLowerCase());
