/** SVG helpers: work out a drawing size and make the markup safe to load as an <img>. */

export interface Size { width: number; height: number }

const rootTag = (text: string) => /<svg\b[^>]*>/i.exec(text)?.[0] ?? "";
const attr = (tag: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(1).find((v) => v !== undefined);
const px = (v: string | undefined): number | null => {
  const m = /^\s*([\d.]+)\s*(px|pt)?\s*$/i.exec(v ?? "");
  const n = m ? parseFloat(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? (m![2]?.toLowerCase() === "pt" ? n * (4 / 3) : n) : null;
};

/** Intrinsic size from width/height, else the viewBox, else the browser default of 300×150. */
export function svgIntrinsicSize(text: string): Size {
  const tag = rootTag(text);
  const w = px(attr(tag, "width"));
  const h = px(attr(tag, "height"));
  const vb = (attr(tag, "viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const hasVb = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
  if (w && h) return { width: w, height: h };
  if (hasVb) {
    const ratio = vb[2] / vb[3];
    if (w) return { width: w, height: w / ratio };
    if (h) return { width: h * ratio, height: h };
    return { width: vb[2], height: vb[3] };
  }
  return { width: w ?? 300, height: h ?? 150 };
}

/** Root tag rewritten with an xmlns, a viewBox and an explicit pixel size so it renders at a known resolution. */
export function normalizeSvg(text: string, width: number, height: number): string {
  const tag = rootTag(text);
  if (!tag) throw new Error("Not an SVG file");
  const intrinsic = svgIntrinsicSize(text);
  const viewBox = attr(tag, "viewBox") ?? `0 0 ${intrinsic.width} ${intrinsic.height}`;
  let cleaned = tag
    .replace(/(?:^|\s)(width|height|viewBox)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
    .replace(/<svg\b/i, "<svg");
  if (!/\sxmlns\s*=/.test(cleaned)) cleaned = cleaned.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  cleaned = cleaned.replace(/\/?>$/, (end) => ` width="${Math.round(width)}" height="${Math.round(height)}" viewBox="${viewBox}"${end}`);
  return text.replace(tag, cleaned);
}
