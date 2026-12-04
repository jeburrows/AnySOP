import MarkdownIt from "markdown-it";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, appendBezierCurve, clip, closePath, endPath, fill, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb, setFillingColor, setLineWidth, setStrokingColor, stroke } from "pdf-lib";
import type { Project } from "../model";
import { planSteps, stripMarkdown } from "./common";
import { onAccent } from "../theme";
import { faceBytes, fontKey, type LoadedFont } from "./fonts";
import { customName, headingColor, hexToRgb, imageRadiusPx, resolveColors, templateInfo, type ExportOptions, type FontChoice, type Layout } from "./options";

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

interface Run { text: string; bold: boolean; italic: boolean; code: boolean; link: boolean }
interface FontSet { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }
interface Fonts { headline: FontSet; sub: FontSet; body: FontSet; mono: PDFFont }

const PAGE: Record<string, [number, number]> = { letter: [612, 792], a4: [595.28, 841.89] };
const MARGIN = 54;
const HEADER_H = 40;
const FOOTER_H = 36;
const MUTED = rgb(0.42, 0.45, 0.5);

/** Spacing/size presets for each page layout. */
const METRICS: Record<Layout, { body: number; lead: number; para: number; stepGap: number; imgMax: number; imgGap: number }> = {
  condensed: { body: 10, lead: 1.3, para: 1, stepGap: 8, imgMax: 0.42, imgGap: 8 },
  together: { body: 11, lead: 1.4, para: 3, stepGap: 14, imgMax: 0.7, imgGap: 14 },
  perPage: { body: 11, lead: 1.4, para: 3, stepGap: 14, imgMax: 0.78, imgGap: 14 },
};

const col = (hex: string) => { const [r, g, b] = hexToRgb(hex); return rgb(r / 255, g / 255, b / 255); };

async function loadFonts(doc: PDFDocument, o: ExportOptions, custom: Map<string, LoadedFont>): Promise<Fonts> {
  const F = StandardFonts;
  doc.registerFontkit(fontkit);
  const mono = await doc.embedFont(F.Courier);
  const std = {
    sans: [F.Helvetica, F.HelveticaBold, F.HelveticaOblique, F.HelveticaBoldOblique],
    serif: [F.TimesRoman, F.TimesRomanBold, F.TimesRomanItalic, F.TimesRomanBoldItalic],
    mono: [F.Courier, F.CourierBold, F.CourierOblique, F.CourierBoldOblique],
  } as const;
  const embedded = new Map<Uint8Array, PDFFont>(); // a style that stands in for another is embedded once
  const embed = async (bytes: Uint8Array) => {
    let f = embedded.get(bytes);
    if (!f) embedded.set(bytes, (f = await doc.embedFont(bytes, { subset: true })));
    return f;
  };
  const cache = new Map<string, FontSet>(); // roles that share a font embed it once
  const setFor = async (c: FontChoice): Promise<FontSet> => {
    const name = customName(c);
    const font = name ? custom.get(fontKey(name)) : undefined;
    if (name && !font) throw new Error(`The font “${name}” isn't in your font library. Add its files again or choose another font.`);
    const key = font ? `c:${fontKey(name!)}` : `s:${c.family === "custom" ? "sans" : c.family}`;
    const hit = cache.get(key);
    if (hit) return hit;
    let set: FontSet;
    if (font) {
      const get = (w: 400 | 700, i: boolean) => embed(faceBytes(font, w, i));
      set = { regular: await get(400, false), bold: await get(700, false), italic: await get(400, true), boldItalic: await get(700, true) };
    } else {
      const [r, b, i, bi] = std[c.family === "custom" ? "sans" : c.family];
      const regular = await doc.embedFont(r), bold = await doc.embedFont(b), italic = await doc.embedFont(i), boldItalic = await doc.embedFont(bi);
      set = { regular, bold, italic, boldItalic };
    }
    cache.set(key, set);
    return set;
  };
  const headline = await setFor(o.fonts.headline);
  const sub = await setFor(o.fonts.subHeadline);
  const body = await setFor(o.fonts.body);
  return { headline, sub, body, mono };
}

/** Fonts only draw characters they contain: swap anything else for "?" so embedding never throws. */
function makeSanitizer(font: PDFFont) {
  const ok = new Set(font.getCharacterSet());
  const map: Record<string, string> = { "→": "->", "←": "<-", "✓": "v", " ": " ", "​": "" };
  return (s: string) =>
    Array.from(s.replace(/\t/g, "    "))
      .map((ch) => (ok.has(ch.codePointAt(0)!) ? ch : map[ch] ?? "?"))
      .join("");
}

type Block =
  | { type: "para"; runs: Run[]; indent: number; bullet?: string }
  | { type: "code"; text: string; indent: number }
  | { type: "rule" };

function inlineRuns(children: ReturnType<typeof md.parseInline>[number]["children"]): Run[] {
  const runs: Run[] = [];
  let bold = 0, italic = 0, link = 0;
  for (const t of children ?? []) {
    if (t.type === "strong_open") bold++;
    else if (t.type === "strong_close") bold--;
    else if (t.type === "em_open") italic++;
    else if (t.type === "em_close") italic--;
    else if (t.type === "link_open") link++;
    else if (t.type === "link_close") link--;
    else if (t.type === "text") runs.push({ text: t.content, bold: bold > 0, italic: italic > 0, code: false, link: link > 0 });
    else if (t.type === "code_inline") runs.push({ text: t.content, bold: false, italic: false, code: true, link: false });
    else if (t.type === "softbreak" || t.type === "hardbreak") runs.push({ text: "\n", bold: false, italic: false, code: false, link: false });
  }
  return runs;
}

/** Flatten Markdown into paragraph / code / rule blocks with list indentation. */
function toBlocks(src: string): Block[] {
  const tokens = md.parse(src, {});
  const blocks: Block[] = [];
  const lists: { ordered: boolean; n: number }[] = [];
  let pendingBullet: string | undefined;
  for (const t of tokens) {
    switch (t.type) {
      case "bullet_list_open": lists.push({ ordered: false, n: 0 }); break;
      case "ordered_list_open": lists.push({ ordered: true, n: (t.attrGet("start") ? Number(t.attrGet("start")) : 1) - 1 }); break;
      case "bullet_list_close":
      case "ordered_list_close": lists.pop(); break;
      case "list_item_open": {
        const l = lists[lists.length - 1];
        if (l) { l.n++; pendingBullet = l.ordered ? `${l.n}.` : "•"; }
        break;
      }
      case "inline":
        blocks.push({ type: "para", runs: inlineRuns(t.children), indent: lists.length * 16, bullet: pendingBullet });
        pendingBullet = undefined;
        break;
      case "fence":
      case "code_block":
        blocks.push({ type: "code", text: t.content.replace(/\n$/, ""), indent: lists.length * 16 });
        break;
      case "hr": blocks.push({ type: "rule" }); break;
    }
  }
  return blocks;
}

export async function exportPdf(
  project: Project, images: Map<string, Uint8Array>, o: ExportOptions, custom: Map<string, LoadedFont> = new Map(),
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setCreator("AnySOP");
  doc.setProducer("AnySOP");
  doc.setTitle(stripMarkdown(project.title) || "Untitled manual");
  const fonts = await loadFonts(doc, o, custom);
  const sanitizers = new Map<FontSet, (t: string) => string>();
  const cleanWith = (set: FontSet) => { let f = sanitizers.get(set); if (!f) sanitizers.set(set, (f = makeSanitizer(set.regular))); return f; };
  const clean = cleanWith(fonts.body);
  const cleanMono = makeSanitizer(fonts.mono);
  const [pw, ph] = PAGE[o.pageSize] ?? PAGE.letter;
  const contentW = pw - MARGIN * 2;
  const top = ph - MARGIN - HEADER_H;
  const bottom = MARGIN + FOOTER_H;
  const accent = col(o.accent);
  const onAccentRgb = (() => { const [r, g, b] = hexToRgb(onAccent(hexToRgb(o.accent))); return rgb(r / 255, g / 255, b / 255); })();
  const colors = resolveColors(o);
  const INK = col(colors.body);
  const tpl = templateInfo(o.template);
  const modern = o.template === "modern";
  const M = METRICS[o.layout];

  let page: PDFPage = doc.addPage([pw, ph]);
  // the first page has no running header, so its title can start higher (band templates run to the page edge)
  let y = tpl.band ? ph - 18 : ph - 46;
  /** While true, layout runs without drawing or adding pages, only to measure how much height something needs. */
  let dry = false;
  const newPage = () => { if (dry) return; page = doc.addPage([pw, ph]); y = top; };
  const ensure = (h: number) => { if (!dry && y - h < bottom) newPage(); };
  const measure = (fn: () => void) => { const y0 = y; dry = true; fn(); dry = false; const h = y0 - y; y = y0; return h; };

  // drawing primitives that do nothing while measuring
  const text = (t: string, opts: Parameters<PDFPage["drawText"]>[1]) => { if (!dry) page.drawText(t, opts); };
  const line = (opts: Parameters<PDFPage["drawLine"]>[0]) => { if (!dry) page.drawLine(opts); };
  const rect = (opts: Parameters<PDFPage["drawRectangle"]>[0]) => { if (!dry) page.drawRectangle(opts); };

  const fontFor = (r: Run, set: FontSet) => (r.code ? fonts.mono : r.bold && r.italic ? set.boldItalic : r.bold ? set.bold : r.italic ? set.italic : set.regular);

  /** Rounded-rectangle outline from (x, y) = bottom-left corner, as PDF path operators. */
  const roundedPath = (x: number, y: number, w: number, h: number, r: number) => {
    const k = r * 0.5522847498; // bezier handle length for a quarter circle
    return [
      moveTo(x + r, y), lineTo(x + w - r, y),
      appendBezierCurve(x + w - r + k, y, x + w, y + r - k, x + w, y + r),
      lineTo(x + w, y + h - r),
      appendBezierCurve(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h),
      lineTo(x + r, y + h),
      appendBezierCurve(x + r - k, y + h, x, y + h - r + k, x, y + h - r),
      lineTo(x, y + r),
      appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
      closePath(),
    ];
  };
  /** Filled rounded rectangle (pdf-lib has no corner radius option). */
  const fillRounded = (x: number, y: number, w: number, h: number, r: number, color: ReturnType<typeof rgb>) => {
    if (dry) return;
    page.pushOperators(pushGraphicsState(), setFillingColor(color), ...roundedPath(x, y, w, h, r), fill(), popGraphicsState());
  };
  /** Screenshot clipped to rounded corners, with a thin matching outline. */
  const drawRoundedImage = (img: Awaited<ReturnType<PDFDocument["embedPng"]>>, x: number, y: number, w: number, h: number, r: number) => {
    if (dry) return;
    page.pushOperators(pushGraphicsState(), ...roundedPath(x, y, w, h, r), clip(), endPath());
    page.drawImage(img, { x, y, width: w, height: h });
    page.pushOperators(popGraphicsState());
    page.pushOperators(
      pushGraphicsState(), setLineWidth(0.75), setStrokingColor(rgb(0.8, 0.82, 0.85)),
      ...roundedPath(x, y, w, h, r), stroke(), popGraphicsState(),
    );
  };

  /** Draw runs with word wrapping, advancing y. */
  const drawRuns = (runs: Run[], x0: number, width: number, size: number, opts: { color?: ReturnType<typeof rgb>; bullet?: string; forceBold?: boolean; set?: FontSet } = {}) => {
    const set = opts.set ?? fonts.body;
    const cleanText = cleanWith(set);
    const lead = size * M.lead;
    const words: { text: string; run: Run }[] = [];
    for (const r of runs) {
      const t = r.code ? cleanMono(r.text) : cleanText(r.text);
      for (const part of t.split(/(\n|\s+)/)) if (part !== "") words.push({ text: part, run: r.code ? r : { ...r, bold: r.bold || !!opts.forceBold } });
    }
    let x = x0;
    ensure(lead);
    if (opts.bullet) text(clean(opts.bullet), { x: x0 - 14, y: y - size, size, font: fonts.body.regular, color: INK });
    let lineStart = true;
    for (const w of words) {
      if (w.text === "\n") { y -= lead; ensure(lead); x = x0; lineStart = true; continue; }
      const isSpace = /^\s+$/.test(w.text);
      if (isSpace && lineStart) continue;
      const font = fontFor(w.run, set);
      const width1 = font.widthOfTextAtSize(w.text, size);
      if (!isSpace && x + width1 > x0 + width && x > x0) { y -= lead; ensure(lead); x = x0; lineStart = true; }
      if (isSpace && x + width1 > x0 + width) continue;
      if (!isSpace) {
        text(w.text, { x, y: y - size, size, font, color: w.run.link ? rgb(0.1, 0.3, 0.8) : opts.color ?? INK });
        lineStart = false;
      }
      x += width1;
    }
    y -= lead;
  };

  const drawBlocks = (blocks: Block[], x0: number, width: number, size: number) => {
    for (const b of blocks) {
      if (b.type === "rule") { ensure(12); line({ start: { x: x0, y: y - 4 }, end: { x: x0 + width, y: y - 4 }, thickness: 0.5, color: MUTED }); y -= 12; continue; }
      if (b.type === "code") {
        for (const ln of b.text.split("\n")) {
          ensure(size * 1.3);
          rect({ x: x0 + b.indent - 4, y: y - size * 1.3 + 2, width: width - b.indent + 8, height: size * 1.3, color: rgb(0.95, 0.96, 0.97) });
          text(cleanMono(ln), { x: x0 + b.indent, y: y - size, size: size - 1, font: fonts.mono, color: rgb(0.12, 0.16, 0.22) });
          y -= size * 1.3;
        }
        y -= 6;
        continue;
      }
      drawRuns(b.runs, x0 + b.indent, width - b.indent, size, { bullet: b.bullet });
      y -= M.para;
    }
  };

  // ---- title block
  const title = cleanWith(fonts.headline)(stripMarkdown(project.title) || "Untitled manual");
  let logo: Awaited<ReturnType<PDFDocument["embedPng"]>> | null = null;
  if (o.logo) logo = await doc.embedPng(o.logo.png);
  const logoDims = logo ? (() => { const s = Math.min(150 / logo.width, 44 / logo.height, 1); return { w: logo.width * s, h: logo.height * s }; })() : null;
  const titleBlockH = 56;
  if (tpl.band) rect({ x: 0, y: y - titleBlockH + 18, width: pw, height: titleBlockH, color: accent });
  const maxTitleW = contentW - (logoDims ? logoDims.w + 16 : 0);
  let ts = modern ? 30 : 24;
  while (ts > 14 && fonts.headline.bold.widthOfTextAtSize(title, ts) > maxTitleW) ts -= 1;
  if (modern) {
    // short accent bar, then a large title with plenty of air and no full-width rule
    rect({ x: MARGIN, y: y - 5, width: 44, height: 5, color: accent });
    text(title, { x: MARGIN, y: y - 5 - 14 - ts, size: ts, font: fonts.headline.bold, color: col(colors.title) });
    if (logo && logoDims) page.drawImage(logo, { x: pw - MARGIN - logoDims.w, y: y - 19 - ts + 2, width: logoDims.w, height: logoDims.h });
    y -= 5 + 14 + ts + 16;
    y -= o.layout === "condensed" ? 4 : 10;
  } else {
    text(title, { x: MARGIN, y: y - ts, size: ts, font: fonts.headline.bold, color: col(colors.title) });
    if (logo && logoDims) page.drawImage(logo, { x: pw - MARGIN - logoDims.w, y: y - logoDims.h + 8, width: logoDims.w, height: logoDims.h });
    y -= titleBlockH - 6;
    if (!tpl.band) line({ start: { x: MARGIN, y: y + 10 }, end: { x: pw - MARGIN, y: y + 10 }, thickness: 2.5, color: accent });
    y -= o.layout === "condensed" ? 8 : 14;
  }
  if (project.description.trim()) { drawBlocks(toBlocks(project.description), MARGIN, contentW, M.body); y -= o.layout === "condensed" ? 4 : 10; }

  // ---- steps
  const plan = planSteps(project);
  for (let i = 0; i < plan.length; i++) {
    const { step, label: makeLabel } = plan[i];
    const indent = (step.level - 1) * 18;
    const x0 = MARGIN + indent;
    const w = contentW - indent;
    const hsize = Math.max(12, 17 - (step.level - 1) * 1.5) - (o.layout === "condensed" ? 1.5 : 0);
    const img = images.get(step.id);
    const embedded = img ? await doc.embedPng(img) : null;
    const maxImgH = (top - bottom) * M.imgMax;
    const imgH = embedded ? embedded.height * Math.min(w / embedded.width, maxImgH / embedded.height, 1) : 0;
    const imageFirst = step.instructionsPosition === "below" || !step.instructions.trim();
    const hcolor = col(headingColor(colors, step.level));
    const label = stripMarkdown(makeLabel(o.showStepNumbers && !modern));
    const showPill = modern && o.showStepNumbers && step.title.trim() !== "";

    const drawStep = () => {
      // keep the heading with what follows it
      ensure(hsize * 1.4 + 8 + (imageFirst ? imgH + M.imgGap : 60));
      let off = 0;
      if (modern) {
        // step marker drawn inline before the heading: an accent pill with the number, or a small accent bar
        if (showPill) {
          const num = plan[i].number;
          const numW = fonts.headline.bold.widthOfTextAtSize(num, 9);
          const pillW = Math.max(18, numW + 12), pillH = 16, mid = y - hsize * 0.64;
          fillRounded(x0, mid - pillH / 2, pillW, pillH, pillH / 2, accent);
          text(num, { x: x0 + (pillW - numW) / 2, y: mid - 3.2, size: 9, font: fonts.headline.bold, color: onAccentRgb });
          off = pillW + 8;
        } else {
          fillRounded(x0, y - hsize * 0.98, 3.5, hsize * 0.92, 1.75, accent);
          off = 11;
        }
      }
      drawRuns([{ text: label, bold: true, italic: false, code: false, link: false }], x0 + off, w - off, hsize, { color: hcolor, forceBold: true, set: step.level <= 1 ? fonts.headline : fonts.sub });
      y -= 4;
      const drawImage = () => {
        if (!embedded) return;
        const scale = Math.min(w / embedded.width, maxImgH / embedded.height, 1);
        const iw = embedded.width * scale, ih = embedded.height * scale;
        ensure(ih + M.imgGap);
        const ix = o.imageAlign === "center" ? x0 + (w - iw) / 2 : x0;
        const r = Math.min(imageRadiusPx(o.imageRadius), iw / 2, ih / 2);
        if (r > 0) {
          drawRoundedImage(embedded, ix, y - ih, iw, ih, r);
        } else {
          rect({ x: ix - 0.5, y: y - ih - 0.5, width: iw + 1, height: ih + 1, borderColor: rgb(0.8, 0.82, 0.85), borderWidth: 0.75 });
          if (!dry) page.drawImage(embedded, { x: ix, y: y - ih, width: iw, height: ih });
        }
        y -= ih + M.imgGap;
      };
      const drawText = () => { if (step.instructions.trim()) drawBlocks(toBlocks(step.instructions), x0, w, M.body); };
      if (step.instructionsPosition === "above") { drawText(); drawImage(); } else { drawImage(); drawText(); }
      if (modern && i < plan.length - 1 && o.layout !== "perPage") {
        y -= M.stepGap / 2;
        line({ start: { x: MARGIN, y }, end: { x: pw - MARGIN, y }, thickness: 0.5, color: rgb(0.9, 0.91, 0.94) });
        y -= M.stepGap / 2;
      } else y -= M.stepGap;
    };

    if (o.layout === "perPage") {
      if (i > 0) newPage();
    } else if (o.layout === "together") {
      const needed = measure(drawStep);
      if (needed > y - bottom && needed <= top - bottom && y < top) newPage(); // fits on a fresh page but not here
    }
    drawStep();
  }

  // ---- running header/footer (needs the final page count)
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    if (i > 0) {
      p.drawText(title, { x: MARGIN, y: ph - MARGIN - 12, size: 9, font: fonts.body.regular, color: MUTED });
      p.drawLine({ start: { x: MARGIN, y: ph - MARGIN - 20 }, end: { x: pw - MARGIN, y: ph - MARGIN - 20 }, thickness: 0.5, color: modern ? rgb(0.88, 0.9, 0.93) : accent });
    }
    p.drawLine({ start: { x: MARGIN, y: MARGIN + 18 }, end: { x: pw - MARGIN, y: MARGIN + 18 }, thickness: 0.5, color: rgb(0.85, 0.87, 0.9) });
    if (o.footerText.trim()) p.drawText(clean(o.footerText.trim()), { x: MARGIN, y: MARGIN + 4, size: 9, font: fonts.body.regular, color: MUTED });
    const pageLabel = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pageLabel, { x: pw - MARGIN - fonts.body.regular.widthOfTextAtSize(pageLabel, 9), y: MARGIN + 4, size: 9, font: fonts.body.regular, color: MUTED });
  });

  return doc.save();
}
