import { fontKey, isValidFontName } from "./fonts";
export type FontFamily = "sans" | "serif" | "mono";
export type TemplateId = "clean" | "modern" | "corporate" | "technical";
export type PageSize = "letter" | "a4";
/** How steps are laid out across pages (PDF) and when printing the HTML. */
export type Layout = "condensed" | "together" | "perPage";

/** headline/subHeadline match the font roles; title only matters on templates with a header band. */
/** Corner rounding for screenshots in PDF and HTML exports. */
export type ImageRadius = "none" | "small" | "medium" | "large";
export const IMAGE_RADII: { id: ImageRadius; name: string; px: number }[] = [
  { id: "none", name: "Square", px: 0 },
  { id: "small", name: "Small", px: 6 },
  { id: "medium", name: "Medium", px: 12 },
  { id: "large", name: "Large", px: 20 },
];
export const imageRadiusPx = (id: ImageRadius) => IMAGE_RADII.find((r) => r.id === id)?.px ?? 0;

/** Where screenshots sit within the text column. */
export type ImageAlign = "left" | "center";
export const IMAGE_ALIGNS: { id: ImageAlign; name: string }[] = [{ id: "left", name: "Left" }, { id: "center", name: "Centered" }];

export interface ColorSet { title: string; headline: string; subHeadline: string; body: string }
/** Colors the user has changed; anything missing follows the template and accent. */
export type ColorOverrides = Partial<ColorSet>;

/** A built-in font family, or a font the user added from files (by family name, see fontLibrary). */
export interface FontChoice { family: FontFamily | "custom"; custom: string }
/** headline = title + Heading 1 (top-level steps); subHeadline = Heading 2/3 (sub-steps); body = everything else. */
export type FontRole = "headline" | "subHeadline" | "body";
export const FONT_ROLES: { id: FontRole; label: string; hint: string }[] = [
  { id: "headline", label: "Headline", hint: "Document title and top-level step headings" },
  { id: "subHeadline", label: "Sub-headline", hint: "Headings of sub-steps (levels 2 and deeper)" },
  { id: "body", label: "Body", hint: "Instructions, description, footer and page numbers" },
];

export interface ExportOptions {
  template: TemplateId;
  /** Always the app's theme color; set at export time, never stored in presets. */
  accent: string; // #rrggbb
  fonts: Record<FontRole, FontChoice>;
  layout: Layout;
  imageRadius: ImageRadius;
  imageAlign: ImageAlign;
  pageSize: PageSize;
  footerText: string;
  logo: { png: Uint8Array; width: number; height: number } | null;
  showStepNumbers: boolean;
  colors: ColorOverrides;
}

export const DEFAULT_EXPORT: ExportOptions = {
  template: "clean",
  accent: "#FF4F00",
  fonts: {
    headline: { family: "sans", custom: "" },
    subHeadline: { family: "sans", custom: "" },
    body: { family: "sans", custom: "" },
  },
  layout: "together",
  imageRadius: "small",
  imageAlign: "left",
  pageSize: "letter",
  footerText: "",
  logo: null,
  showStepNumbers: false,
  colors: {},
};

export interface TemplateInfo {
  id: TemplateId;
  name: string;
  /** Solid header band behind the title (corporate), or just an accent rule (clean/technical). */
  band: boolean;
}

export const TEMPLATES: TemplateInfo[] = [
  { id: "clean", name: "Clean", band: false },
  { id: "modern", name: "Modern", band: false },
  { id: "corporate", name: "Corporate", band: true },
  { id: "technical", name: "Technical", band: false },
];

export const LAYOUTS: { id: Layout; name: string; hint: string }[] = [
  { id: "condensed", name: "Condensed", hint: "Steps flow continuously with tighter spacing and smaller screenshots." },
  { id: "together", name: "Keep steps and screenshots together", hint: "A step moves to the next page rather than being split across two." },
  { id: "perPage", name: "One step per page", hint: "Every step starts on its own page." },
];

export const templateInfo = (id: TemplateId) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

export const CSS_FONTS: Record<FontFamily, string> = {
  sans: `-apple-system, "Segoe UI", Helvetica, Arial, sans-serif`,
  serif: `Georgia, "Times New Roman", Times, serif`,
  mono: `ui-monospace, "SF Mono", Menlo, Consolas, monospace`,
};

/** The family name of a custom font choice, or null when it uses a built-in family. */
export const customName = (c: FontChoice): string | null => (c.family === "custom" && isValidFontName(c.custom) ? c.custom.trim() : null);

/** Every distinct custom font the options need. */
export const customFontNames = (o: ExportOptions): string[] => {
  const seen = new Map<string, string>();
  for (const r of FONT_ROLES) { const n = customName(o.fonts[r.id]); if (n && !seen.has(fontKey(n))) seen.set(fontKey(n), n); }
  return [...seen.values()];
};

export function cssFontStack(c: FontChoice): string {
  const n = customName(c);
  if (n) return `"${n}", ${CSS_FONTS.sans}`;
  return CSS_FONTS[c.family === "custom" ? "sans" : c.family];
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [37, 99, 235];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const validHex = (v: string | undefined) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);

/** Final colors: the user's choice where set, otherwise derived from the template and accent. */
export function resolveColors(o: ExportOptions): ColorSet {
  const band = templateInfo(o.template).band;
  const headline = validHex(o.colors.headline) ?? o.accent;
  return {
    headline,
    subHeadline: validHex(o.colors.subHeadline) ?? o.accent,
    body: validHex(o.colors.body) ?? "#1f2937",
    // On a header band the title sits on the accent color, so it has its own setting; otherwise it is a headline.
    title: band ? validHex(o.colors.title) ?? "#ffffff" : headline,
  };
}

/** Color for a step heading by nesting level (1 → headline, 2 and deeper → sub-headline). */
export const headingColor = (c: ColorSet, level: number) => (level <= 1 ? c.headline : c.subHeadline);
