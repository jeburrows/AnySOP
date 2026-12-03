/** Vector annotations drawn on a step's screenshot. Coordinates are in image pixels. */

export type Arrow = "none" | "end" | "start" | "both";

interface Common {
  id: string;
  color: string;
}
export interface LineAnn extends Common {
  kind: "line";
  x1: number; y1: number; x2: number; y2: number;
  width: number;
  arrow: Arrow;
}
export interface RectAnn extends Common {
  kind: "rect";
  x: number; y: number; w: number; h: number;
  width: number;
  radius: number;
  fillOpacity: number; // 0 = no fill
}
export interface OvalAnn extends Common {
  kind: "oval";
  x: number; y: number; w: number; h: number;
  width: number;
  fillOpacity: number;
}
export interface HighlightAnn extends Common {
  kind: "highlight";
  x: number; y: number; w: number; h: number;
  opacity: number;
}
export interface BlurAnn {
  id: string;
  kind: "blur";
  x: number; y: number; w: number; h: number;
  radius: number;
}
export interface TextAnn extends Common {
  kind: "text";
  x: number; y: number;
  text: string;
  size: number;
  shadow?: boolean;
}
export interface SequenceAnn extends Common {
  kind: "sequence";
  x: number; y: number; // centre
  size: number; // diameter
}

export type Annotation = LineAnn | RectAnn | OvalAnn | HighlightAnn | BlurAnn | TextAnn | SequenceAnn;
export type RectLike = RectAnn | OvalAnn | HighlightAnn | BlurAnn;
export type Tool = "select" | Annotation["kind"];

export const isRectLike = (a: Annotation): a is RectLike =>
  a.kind === "rect" || a.kind === "oval" || a.kind === "highlight" || a.kind === "blur";

/** `level` is the size-dot index (0 = smallest); it is shared by all tools so the size sticks when you switch tools. */
export interface Style {
  color: string;
  level: number;
}
export const DEFAULT_STYLE: Style = { color: "#e11d48", level: 2 };

export function makeAnnotation(kind: Exclude<Tool, "select">, id: string, x: number, y: number, s: Style): Annotation {
  const pickSize = (k: Annotation["kind"]) => { const v = sizeScale(k)!.values; return v[Math.max(0, Math.min(v.length - 1, s.level))]; };
  switch (kind) {
    case "line":
      return { id, kind, x1: x, y1: y, x2: x, y2: y, width: pickSize("line"), arrow: "end", color: s.color };
    case "rect":
      return { id, kind, x, y, w: 0, h: 0, width: pickSize("rect"), radius: 0, fillOpacity: 0, color: s.color };
    case "oval":
      return { id, kind, x, y, w: 0, h: 0, width: pickSize("oval"), fillOpacity: 0, color: s.color };
    case "highlight":
      return { id, kind, x, y, w: 0, h: 0, opacity: 0.4, color: "#facc15" };
    case "blur":
      return { id, kind, x, y, w: 0, h: 0, radius: 8 };
    case "text":
      return { id, kind, x, y, text: "Text", size: pickSize("text"), color: s.color };
    case "sequence":
      return { id, kind, x, y, size: pickSize("sequence"), color: s.color };
  }
}

export interface Box { x: number; y: number; w: number; h: number }

export function normBox(a: { x: number; y: number; w: number; h: number }): Box {
  return { x: Math.min(a.x, a.x + a.w), y: Math.min(a.y, a.y + a.h), w: Math.abs(a.w), h: Math.abs(a.h) };
}

export function textBox(a: TextAnn): Box {
  const lines = a.text.split("\n");
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return { x: a.x, y: a.y, w: longest * a.size * 0.6, h: lines.length * a.size * 1.25 };
}

export function boundsOf(a: Annotation): Box {
  if (isRectLike(a)) return normBox(a);
  if (a.kind === "line") {
    return { x: Math.min(a.x1, a.x2), y: Math.min(a.y1, a.y2), w: Math.abs(a.x2 - a.x1), h: Math.abs(a.y2 - a.y1) };
  }
  if (a.kind === "text") return textBox(a);
  return { x: a.x - a.size / 2, y: a.y - a.size / 2, w: a.size, h: a.size };
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTest(a: Annotation, px: number, py: number, tolerance = 6): boolean {
  if (a.kind === "line") return distToSegment(px, py, a.x1, a.y1, a.x2, a.y2) <= Math.max(tolerance, a.width / 2 + 2);
  if (a.kind === "sequence") return Math.hypot(px - a.x, py - a.y) <= a.size / 2 + 2;
  const b = boundsOf(a);
  return px >= b.x - 2 && px <= b.x + b.w + 2 && py >= b.y - 2 && py <= b.y + b.h + 2;
}

/** Topmost annotation under the point (later in the array draws on top). */
export function pick(anns: Annotation[], px: number, py: number): Annotation | null {
  for (let i = anns.length - 1; i >= 0; i--) if (hitTest(anns[i], px, py)) return anns[i];
  return null;
}

export function translate<T extends Annotation>(a: T, dx: number, dy: number): T {
  if (a.kind === "line") return { ...a, x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy };
  return { ...a, x: (a as { x: number }).x + dx, y: (a as { y: number }).y + dy } as T;
}

/** Make a rect-like annotation span two corner points (works for any drag direction). */
export function spanCorners<T extends RectLike>(a: T, ax: number, ay: number, bx: number, by: number): T {
  return { ...a, x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
}

export type Corner = "nw" | "ne" | "sw" | "se";
export function cornerPoints(b: Box): Record<Corner, [number, number]> {
  return { nw: [b.x, b.y], ne: [b.x + b.w, b.y], sw: [b.x, b.y + b.h], se: [b.x + b.w, b.y + b.h] };
}
export const OPPOSITE: Record<Corner, Corner> = { nw: "se", se: "nw", ne: "sw", sw: "ne" };

/** Annotations too small to be intentional (an accidental click with a drawing tool). */
export function isDegenerate(a: Annotation, min = 4): boolean {
  if (a.kind === "line") return Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < min;
  if (isRectLike(a)) return Math.abs(a.w) < min || Math.abs(a.h) < min;
  return false;
}

/** Numbering of "sequence" badges follows drawing order. */
export function sequenceNumbers(anns: Annotation[]): Map<string, number> {
  const m = new Map<string, number>();
  let n = 0;
  for (const a of anns) if (a.kind === "sequence") m.set(a.id, ++n);
  return m;
}

// ---------------------------------------------------------------- rendering

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n: number) => String(Math.round(n * 100) / 100);

/** Arrowhead length for a stroke width, limited so short lines still look right. */
function headSize(width: number, len: number): number {
  return Math.min(Math.max(14, width * 4), len * 0.9);
}

/** Triangle whose tip sits exactly on (x2, y2); the shaft stops inside it (see arrowShaft). */
function arrowHead(x1: number, y1: number, x2: number, y2: number, width: number, color: string): string {
  const size = headSize(width, Math.hypot(x2 - x1, y2 - y1));
  const back = Math.atan2(y1 - y2, x1 - x2);
  const p = (a: number) => `${num(x2 + Math.cos(a) * size)},${num(y2 + Math.sin(a) * size)}`;
  return `<polygon points="${num(x2)},${num(y2)} ${p(back + 0.42)} ${p(back - 0.42)}" fill="${esc(color)}" stroke="${esc(color)}" stroke-width="1" stroke-linejoin="round"/>`;
}

/** Line endpoints pulled back under any arrowheads so the stroke never pokes past the tip. */
function arrowShaft(a: LineAnn): [number, number, number, number] {
  const len = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
  if (len === 0) return [a.x1, a.y1, a.x2, a.y2];
  const ux = (a.x2 - a.x1) / len, uy = (a.y2 - a.y1) / len;
  const pull = headSize(a.width, len) * 0.75;
  const s = a.arrow === "start" || a.arrow === "both" ? pull : 0;
  const e = a.arrow === "end" || a.arrow === "both" ? pull : 0;
  return [a.x1 + ux * s, a.y1 + uy * s, a.x2 - ux * e, a.y2 - uy * e];
}

/**
 * SVG markup for the annotations only (no <svg> wrapper). `imageHref` is needed for blur regions.
 * Used both by the on-screen canvas and by the exporters, so both always match.
 */
export function annotationsToSvg(anns: Annotation[], imageHref: string, imgW: number, imgH: number): string {
  const seq = sequenceNumbers(anns);
  const defs: string[] = [];
  const out: string[] = [];
  for (const a of anns) {
    switch (a.kind) {
      case "line": {
        // shorten the shaft under arrowheads so the stroke doesn't poke through the tip
        const [sx1, sy1, sx2, sy2] = arrowShaft(a);
        out.push(
          `<line x1="${num(sx1)}" y1="${num(sy1)}" x2="${num(sx2)}" y2="${num(sy2)}" stroke="${esc(a.color)}" stroke-width="${num(a.width)}" stroke-linecap="round"/>`,
        );
        if (a.arrow === "end" || a.arrow === "both") out.push(arrowHead(a.x1, a.y1, a.x2, a.y2, a.width, a.color));
        if (a.arrow === "start" || a.arrow === "both") out.push(arrowHead(a.x2, a.y2, a.x1, a.y1, a.width, a.color));
        break;
      }
      case "rect": {
        const b = normBox(a);
        const fill = a.fillOpacity > 0 ? `fill="${esc(a.color)}" fill-opacity="${num(a.fillOpacity)}"` : `fill="none"`;
        out.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" rx="${num(a.radius)}" ${fill} stroke="${esc(a.color)}" stroke-width="${num(a.width)}"/>`,
        );
        break;
      }
      case "oval": {
        const b = normBox(a);
        const fill = a.fillOpacity > 0 ? `fill="${esc(a.color)}" fill-opacity="${num(a.fillOpacity)}"` : `fill="none"`;
        out.push(
          `<ellipse cx="${num(b.x + b.w / 2)}" cy="${num(b.y + b.h / 2)}" rx="${num(b.w / 2)}" ry="${num(b.h / 2)}" ${fill} stroke="${esc(a.color)}" stroke-width="${num(a.width)}"/>`,
        );
        break;
      }
      case "highlight": {
        const b = normBox(a);
        out.push(
          `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" fill="${esc(a.color)}" fill-opacity="${num(a.opacity)}"/>`,
        );
        break;
      }
      case "blur": {
        const b = normBox(a);
        const id = `blur-${a.id}`;
        defs.push(
          `<clipPath id="${id}-c"><rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}"/></clipPath>` +
            `<filter id="${id}-f" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${num(a.radius)}"/></filter>`,
        );
        out.push(
          `<g clip-path="url(#${id}-c)"><image href="${esc(imageHref)}" x="0" y="0" width="${num(imgW)}" height="${num(imgH)}" filter="url(#${id}-f)"/></g>`,
        );
        break;
      }
      case "text": {
        const lines = a.text.split("\n");
        const tspans = lines
          .map((l, i) => `<tspan x="${num(a.x)}" dy="${i === 0 ? 0 : num(a.size * 1.25)}">${esc(l) || " "}</tspan>`)
          .join("");
        let filter = "";
        if (a.shadow) {
          const fid = `shadow-${a.id}`;
          const d = Math.max(1.5, a.size * 0.06);
          defs.push(
            `<filter id="${fid}" x="-10%" y="-10%" width="125%" height="135%">` +
              `<feGaussianBlur in="SourceAlpha" stdDeviation="${num(d)}"/><feOffset dx="${num(d)}" dy="${num(d)}"/>` +
              `<feComponentTransfer><feFuncA type="linear" slope="0.7"/></feComponentTransfer>` +
              `<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
          );
          filter = ` filter="url(#${fid})"`;
        }
        out.push(
          `<text x="${num(a.x)}" y="${num(a.y + a.size)}" font-family="Helvetica, Arial, sans-serif" font-size="${num(a.size)}" font-weight="600" fill="${esc(a.color)}"${filter}>${tspans}</text>`,
        );
        break;
      }
      case "sequence": {
        const r = a.size / 2;
        out.push(
          `<circle cx="${num(a.x)}" cy="${num(a.y)}" r="${num(r)}" fill="${esc(a.color)}"/>` +
            `<text x="${num(a.x)}" y="${num(a.y)}" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" font-size="${num(r * 1.1)}" font-weight="700" fill="#fff">${seq.get(a.id)}</text>`,
        );
        break;
      }
    }
  }
  return (defs.length ? `<defs>${defs.join("")}</defs>` : "") + out.join("");
}

/** Annotations after cropping the image to `r`: shifted into the new origin; fully-outside ones are dropped. */
export function cropAnnotations(anns: Annotation[], r: Box): Annotation[] {
  return anns
    .filter((a) => {
      const b = boundsOf(a);
      return b.x + b.w > r.x && b.x < r.x + r.w && b.y + b.h > r.y && b.y < r.y + r.h;
    })
    .map((a) => translate(a, -r.x, -r.y));
}

// ---------------------------------------------------------------- size presets (toolbar dots)

export const PRESET_COLORS = ["#e11d48", "#f97316", "#facc15", "#22c55e", "#2563eb", "#8b5cf6", "#111827", "#ffffff"];

export interface SizeScale { key: "width" | "size"; values: number[] }

/** Which property the size dots control for an annotation kind (null = not applicable). All scales have the same number of steps. */
export function sizeScale(kind: Annotation["kind"] | null): SizeScale | null {
  switch (kind) {
    case null: case "line": case "rect": case "oval": return { key: "width", values: [1, 2, 4, 6, 10, 14, 20] };
    case "text": return { key: "size", values: [12, 16, 22, 30, 42, 58, 80] };
    case "sequence": return { key: "size", values: [18, 24, 32, 40, 52, 66, 84] };
    default: return null;
  }
}

export function nearestIndex(values: number[], v: number): number {
  let best = 0;
  values.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(values[best] - v)) best = i; });
  return best;
}
