import MarkdownIt from "markdown-it";
import type { Project } from "../model";
import { planSteps, stripMarkdown } from "./common";
import { fontKey, type LoadedFont } from "./fonts";
import { cssFontStack, customFontNames, imageRadiusPx, resolveColors, templateInfo, type ExportOptions } from "./options";

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const toDataUrl = (png: Uint8Array) => `data:image/png;base64,${base64(png)}`;

/** @font-face rules with the font files embedded, so the page works offline. */
function fontFaceCss(name: string, font: LoadedFont): string {
  return font.faces
    .map((f) => `@font-face{font-family:"${name}";font-style:${f.italic ? "italic" : "normal"};font-weight:${f.weight};font-display:swap;src:url(data:font/${f.format === "otf" ? "otf" : "ttf"};base64,${base64(f.bytes)}) format("${f.format === "otf" ? "opentype" : "truetype"}");}`)
    .join("\n");
}

export function buildCss(o: ExportOptions, fonts: Map<string, LoadedFont> = new Map()): string {
  const t = templateInfo(o.template);
  const c = resolveColors(o);
  const condensed = o.layout === "condensed";
  return `${customFontNames(o).flatMap((n) => (fonts.get(fontKey(n)) ? [fontFaceCss(n, fonts.get(fontKey(n))!)] : [])).join("\n")}
:root { --accent: ${o.accent}; --c-title: ${c.title}; --c-head: ${c.headline}; --c-sub: ${c.subHeadline}; --c-body: ${c.body}; --f-head: ${cssFontStack(o.fonts.headline)}; --f-sub: ${cssFontStack(o.fonts.subHeadline)}; --f-body: ${cssFontStack(o.fonts.body)}; }
* { box-sizing: border-box; }
body { margin: 0; font-family: var(--f-body); color: var(--c-body); line-height: ${condensed ? 1.45 : 1.55}; font-size: ${condensed ? "15px" : "16px"}; background: #fff; }
.page { max-width: 860px; margin: 0 auto; padding: 0 32px 48px; }
header.doc { ${t.band ? `background: var(--accent); margin: 0 -32px ${condensed ? 18 : 28}px; padding: ${condensed ? 20 : 28}px 32px;` : `border-bottom: 4px solid var(--accent); margin: 0 0 ${condensed ? 18 : 28}px; padding: ${condensed ? 24 : 36}px 0 16px;`} display: flex; align-items: center; justify-content: space-between; gap: 24px; }
header.doc h1 { font-family: var(--f-head); margin: 0; font-size: 2rem; line-height: 1.2; color: var(--c-title); }
header.doc img.logo { max-height: 56px; max-width: 200px; }
.description { font-size: 1.05rem; margin-bottom: ${condensed ? 18 : 28}px; }
nav.toc { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 20px; margin-bottom: 32px; background: #f9fafb; }
nav.toc ol { margin: 6px 0 0; padding-left: 0; list-style: none; }
nav.toc li { margin: 2px 0; }
nav.toc a { color: var(--accent); text-decoration: none; }
section.step { margin: 0 0 ${condensed ? 20 : 36}px; padding-bottom: ${condensed ? 14 : 28}px; border-bottom: 1px solid #e5e7eb; ${o.layout === "together" ? "break-inside: avoid;" : ""} }
section.step:last-of-type { border-bottom: 0; }
section.step h2, section.step h3, section.step h4, section.step h5, section.step h6 { margin: 0 0 ${condensed ? 8 : 12}px; line-height: 1.3; }
section.level-1 > :is(h2,h3,h4,h5,h6) { color: var(--c-head); font-family: var(--f-head); }
section.level-2 > :is(h2,h3,h4,h5,h6), section.level-3 > :is(h2,h3,h4,h5,h6), section.level-4 > :is(h2,h3,h4,h5,h6), section.level-5 > :is(h2,h3,h4,h5,h6) { color: var(--c-sub); font-family: var(--f-sub); }
section.step .num { ${o.template === "technical" ? "font-family: ui-monospace, Menlo, Consolas, monospace;" : ""} opacity: .85; margin-right: .4em; }
section.level-2 { margin-left: 24px; } section.level-3 { margin-left: 48px; } section.level-4 { margin-left: 72px; } section.level-5 { margin-left: 96px; }
.instructions p { margin: 0 0 ${condensed ? ".5em" : ".8em"}; }
.instructions code { background: #f3f4f6; padding: 1px 5px; border-radius: 4px; font-size: .92em; }
.instructions pre { background: #111827; color: #f9fafb; padding: 12px 14px; border-radius: 8px; overflow: auto; }
.instructions pre code { background: transparent; padding: 0; }
.shot { margin: ${condensed ? 8 : 12}px 0;${o.imageAlign === "center" ? " text-align: center;" : ""} }
.shot img { max-width: ${condensed ? "75%" : "100%"}; height: auto; border: 1px solid #d1d5db; border-radius: ${imageRadiusPx(o.imageRadius)}px; box-shadow: 0 1px 4px rgba(0,0,0,.12); }
footer.doc { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: .85rem; }
@media print {
  .page { padding: 0; }
  nav.toc { break-after: page; }
  ${o.layout === "perPage" ? "section.step { break-after: page; } section.step:last-of-type { break-after: auto; }" : ""}
}
`;
}

/** Self-contained HTML document. `images` maps step id -> PNG bytes (already flattened with annotations). */
export function exportHtml(project: Project, images: Map<string, Uint8Array>, o: ExportOptions, fonts: Map<string, LoadedFont> = new Map()): string {
  const steps = planSteps(project);
  const title = stripMarkdown(project.title) || "Untitled manual";
  const toc = steps.length > 1
    ? `<nav class="toc"><strong>Contents</strong><ol>${steps
        .map((s) => `<li style="padding-left:${(s.step.level - 1) * 18}px"><a href="#step-${s.step.id}">${o.showStepNumbers ? esc(s.number) + ". " : ""}${esc(stripMarkdown(s.heading))}</a></li>`)
        .join("")}</ol></nav>`
    : "";
  const body = steps
    .map(({ step, number, heading }) => {
      const numbered = o.showStepNumbers && step.title.trim() !== "";
      const tag = `h${Math.min(6, step.level + 1)}`;
      const png = images.get(step.id);
      const img = png ? `<div class="shot"><img src="${toDataUrl(png)}" alt="${esc(step.image?.alt || stripMarkdown(heading))}"></div>` : "";
      const text = step.instructions.trim() ? `<div class="instructions">${md.render(step.instructions)}</div>` : "";
      const parts = step.instructionsPosition === "above" ? text + img : img + text;
      const head = `<${tag} id="step-${step.id}">${numbered ? `<span class="num">${esc(number)}.</span>` : ""}${step.title.trim() ? md.renderInline(step.title) : esc(heading)}</${tag}>`;
      return `<section class="step level-${step.level}">${head}${parts}</section>`;
    })
    .join("\n");
  const logo = o.logo ? `<img class="logo" src="${toDataUrl(o.logo.png)}" alt="Logo">` : "";
  const footer = o.footerText.trim() ? `<footer class="doc">${esc(o.footerText.trim())}</footer>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="AnySOP"><title>${esc(title)}</title>
<style>${buildCss(o, fonts)}</style></head>
<body><div class="page">
<header class="doc"><h1>${esc(title)}</h1>${logo}</header>
${project.description.trim() ? `<div class="description">${md.render(project.description)}</div>` : ""}
${toc}
${body}
${footer}
</div></body></html>
`;
}
