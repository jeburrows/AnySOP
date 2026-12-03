import fontkit from "@pdf-lib/fontkit";

export type FontFormat = "ttf" | "otf";
export interface FontFace { weight: 400 | 700; italic: boolean; format: FontFormat; bytes: Uint8Array }
/** A family the user added from font files on disk. */
export interface LoadedFont { name: string; faces: FontFace[] }

/** Library key for a family name (case-insensitive, so presets keep working if the capitalisation differs). */
export const fontKey = (name: string) => name.trim().toLowerCase();

/** Names go into CSS and the library, so quotes, braces and the like are not allowed. */
export const isValidFontName = (n: string) => /^[^\u0000-\u001f"'\\<>{};]{1,80}$/.test(n.trim());

/** TrueType / OpenType by file signature; the reason string explains anything else. */
export function sniffFormat(bytes: Uint8Array): { format: FontFormat } | { error: string } {
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  if (tag === "\u0000\u0001\u0000\u0000" || tag === "true") return { format: "ttf" };
  if (tag === "OTTO") return { format: "otf" };
  if (tag === "wOFF" || tag === "wOF2") return { error: "web fonts (.woff/.woff2) can't be used; pick the .ttf or .otf version" };
  if (tag === "ttcf") return { error: "font collections (.ttc) aren't supported; pick a single .ttf or .otf file" };
  return { error: "not a TrueType or OpenType font file" };
}

/** Face for a slot, falling back to the nearest available style so every slot is always filled. */
export function pickFace(font: LoadedFont, weight: 400 | 700, italic: boolean): FontFace {
  return (
    font.faces.find((f) => f.weight === weight && f.italic === italic) ??
    font.faces.find((f) => f.weight === weight) ??
    font.faces.find((f) => !f.italic) ??
    font.faces[0]
  );
}

export const faceBytes = (font: LoadedFont, weight: 400 | 700, italic: boolean) => pickFace(font, weight, italic).bytes;

export const styleLabel = (f: Pick<FontFace, "weight" | "italic">) => `${f.weight === 700 ? "Bold" : "Regular"}${f.italic ? " Italic" : ""}`;

interface Candidate { name: string; weightClass: number; italic: boolean; format: FontFormat; bytes: Uint8Array }

/**
 * Read font files, group them into families by the family name inside the files, and assign each file to
 * Regular / Bold / Italic / Bold Italic. Files that can't be used are reported by file name.
 */
export function analyzeFontFiles(files: { name: string; bytes: Uint8Array }[]): { fonts: LoadedFont[]; errors: string[] } {
  const errors: string[] = [];
  const byFamily = new Map<string, Candidate[]>();
  for (const file of files) {
    const sniff = sniffFormat(file.bytes);
    if ("error" in sniff) { errors.push(`${file.name}: ${sniff.error}.`); continue; }
    try {
      const f = fontkit.create(file.bytes);
      const pref = (f as unknown as { getName?(k: string): string | null }).getName?.("preferredFamily");
      const name = (pref || f.familyName || "").trim();
      if (!isValidFontName(name)) { errors.push(`${file.name}: the font has no usable family name.`); continue; }
      const sub = `${f.subfamilyName ?? ""} ${f.fullName ?? ""}`;
      const wc = (f as unknown as { "OS/2"?: { usWeightClass?: number } })["OS/2"]?.usWeightClass;
      const weightClass = typeof wc === "number" && wc > 0 ? wc : /bold/i.test(sub) ? 700 : 400;
      const italic = f.italicAngle !== 0 || /italic|oblique/i.test(sub);
      const list = byFamily.get(fontKey(name)) ?? [];
      list.push({ name, weightClass, italic, format: sniff.format, bytes: file.bytes });
      byFamily.set(fontKey(name), list);
    } catch {
      errors.push(`${file.name}: could not read this font file.`);
    }
  }
  const fonts: LoadedFont[] = [];
  for (const list of byFamily.values()) {
    const faces: FontFace[] = [];
    for (const weight of [400, 700] as const) {
      for (const italic of [false, true]) {
        const pool = list.filter((c) => c.italic === italic);
        // the file whose weight is closest to 400 / 700 (so Regular beats Light and Medium); semi-bold counts as bold
        const best = pool
          .filter((c) => (c.weightClass >= 600) === (weight === 700))
          .sort((a, b) => Math.abs(a.weightClass - weight) - Math.abs(b.weightClass - weight))[0];
        if (best) faces.push({ weight, italic, format: best.format, bytes: best.bytes });
      }
    }
    if (!faces.length) continue;
    // a family with only an italic or only bold file still needs something upright to fall back on
    fonts.push({ name: list[0].name, faces });
  }
  return { fonts, errors };
}
