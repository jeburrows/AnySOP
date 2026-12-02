import { isValidFontName } from "./options";

/** A few popular choices for the picker; any name from fonts.google.com works. */
export const POPULAR_FONTS = [
  "Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins", "Source Sans 3", "Nunito", "Work Sans", "Noto Sans",
  "IBM Plex Sans", "Fira Sans", "PT Sans", "Raleway", "DM Sans", "Merriweather", "Lora", "Playfair Display",
  "Source Serif 4", "IBM Plex Serif", "Space Grotesk", "Roboto Mono", "JetBrains Mono", "Source Code Pro", "IBM Plex Mono",
];

export interface Face { subset: string; weight: number; italic: boolean; url: string }
export interface LoadedFont {
  name: string;
  faces: { weight: 400 | 700; italic: boolean; bytes: Uint8Array }[];
}

/** Parse the @font-face blocks of a Google Fonts CSS response. */
export function parseFontCss(css: string): Face[] {
  const faces: Face[] = [];
  const re = /(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const body = m[2];
    const url = /url\(\s*['"]?([^)'"]+?)['"]?\s*\)/.exec(body)?.[1];
    if (!url) continue;
    const weight = Number(/font-weight:\s*(\d+)/.exec(body)?.[1] ?? 400);
    const italic = /font-style:\s*italic/.test(body);
    faces.push({ subset: m[1] ?? "latin", weight, italic, url });
  }
  return faces;
}

/** The Latin face with exactly this weight/style (falls back to any subset if there is no Latin one). */
export function pickFace(faces: Face[], weight: 400 | 700, italic: boolean): Face | null {
  const latin = faces.filter((f) => f.subset === "latin");
  const pool = latin.length ? latin : faces;
  return pool.find((f) => f.weight === weight && f.italic === italic) ?? null;
}

const familyParam = (name: string) => encodeURIComponent(name.trim()).replace(/%20/g, "+");
const cssUrls = (name: string) => {
  const f = familyParam(name);
  return [
    `https://fonts.googleapis.com/css2?family=${f}:ital,wght@0,400;0,700;1,400;1,700&display=swap`,
    `https://fonts.googleapis.com/css2?family=${f}:wght@400;700&display=swap`,
    `https://fonts.googleapis.com/css2?family=${f}&display=swap`,
  ];
};

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;
const cache = new Map<string, Promise<LoadedFont>>();

/**
 * Download a Google font (regular, bold, and italics where the family has them). Google serves WOFF2 files;
 * both the PDF writer and the HTML export accept that format directly.
 */
export function loadGoogleFont(name: string, fetcher: Fetcher = (u) => fetch(u)): Promise<LoadedFont> {
  const key = name.trim();
  if (!isValidFontName(key)) return Promise.reject(new Error(`"${name}" is not a valid font name`));
  const hit = cache.get(key);
  if (hit) return hit;
  const p = (async (): Promise<LoadedFont> => {
    let css = "";
    let notFound = false;
    for (const url of cssUrls(key)) {
      let res;
      try {
        res = await fetcher(url);
      } catch (e) {
        throw new Error(`Could not reach Google Fonts (${e instanceof Error ? e.message : String(e)}). Check your internet connection.`);
      }
      if (res.ok) { css = await res.text(); break; }
      if (res.status === 400 || res.status === 404) notFound = true;
    }
    const faces = parseFontCss(css);
    if (!faces.length) throw new Error(notFound ? `"${key}" was not found on Google Fonts.` : `Google Fonts returned no font files for "${key}".`);

    const wanted: { weight: 400 | 700; italic: boolean }[] = [
      { weight: 400, italic: false }, { weight: 700, italic: false }, { weight: 400, italic: true }, { weight: 700, italic: true },
    ];
    const loaded: LoadedFont["faces"] = [];
    const bytesByUrl = new Map<string, Uint8Array>();
    for (const w of wanted) {
      const face = pickFace(faces, w.weight, w.italic);
      if (!face) continue;
      let bytes = bytesByUrl.get(face.url);
      if (!bytes) {
        const r = await fetcher(face.url);
        if (!r.ok) throw new Error(`Could not download a font file for "${key}" (HTTP ${r.status}).`);
        bytes = new Uint8Array(await r.arrayBuffer());
        bytesByUrl.set(face.url, bytes);
      }
      loaded.push({ weight: w.weight, italic: w.italic, bytes });
    }
    if (!loaded.some((f) => f.weight === 400 && !f.italic)) throw new Error(`"${key}" has no regular (400) weight to use.`);
    return { name: key, faces: loaded };
  })();
  cache.set(key, p);
  p.catch(() => cache.delete(key)); // don't cache failures
  return p;
}

/** Face for a slot, falling back to the nearest available style so every slot is always filled. */
export function faceBytes(font: LoadedFont, weight: 400 | 700, italic: boolean): Uint8Array {
  const exact = font.faces.find((f) => f.weight === weight && f.italic === italic);
  if (exact) return exact.bytes;
  const sameWeight = font.faces.find((f) => f.weight === weight);
  if (sameWeight) return sameWeight.bytes;
  const upright = font.faces.find((f) => !f.italic);
  return (upright ?? font.faces[0]).bytes;
}
