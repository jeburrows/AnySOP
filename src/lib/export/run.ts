import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { strToU8, zipSync } from "fflate";
import type { MediaMap, Project } from "../model";
import { planSteps, slugify } from "./common";
import { flattenStepImage } from "./flatten";
import { exportHtml } from "./html";
import { fontKey, type LoadedFont } from "./fonts";
import { getFont } from "../fontLibrary";
import { exportMarkdown } from "./markdown";
import { customFontNames, type ExportOptions } from "./options";
import { exportPdf } from "./pdf";

export type Format = "html" | "pdf" | "markdown";

/** Flatten annotations into each step's screenshot. Keyed by step id. */
async function stepImages(project: Project, media: MediaMap): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  for (const s of project.steps) {
    const png = s.image ? media[s.image.mediaId] : undefined;
    if (s.image && png) out.set(s.id, await flattenStepImage(png, s.annotations, s.image.width, s.image.height));
  }
  return out;
}

/** The custom fonts an export needs, from the font library. */
async function libraryFonts(o: ExportOptions): Promise<Map<string, LoadedFont>> {
  const out = new Map<string, LoadedFont>();
  for (const name of customFontNames(o)) {
    const f = await getFont(name);
    if (!f) throw new Error(`The font “${name}” isn't in your font library. Add its files again or choose another font.`);
    out.set(fontKey(name), f);
  }
  return out;
}

/** Build the export in memory (nothing is written) so it can be previewed. */
export async function previewExport(
  format: Format, project: Project, media: MediaMap, o: ExportOptions,
): Promise<{ kind: "pdf"; bytes: Uint8Array } | { kind: "html" | "markdown"; text: string }> {
  const images = await stepImages(project, media);
  if (format === "markdown") return { kind: "markdown", text: exportMarkdown(project, { stepNumbers: o.showStepNumbers }) };
  const fonts = await libraryFonts(o);
  if (format === "html") return { kind: "html", text: exportHtml(project, images, o, fonts) };
  return { kind: "pdf", bytes: await exportPdf(project, images, o, fonts) };
}

/** Build the export and ask where to save it. Returns the saved path, or null if the user cancelled. */
export async function runExport(format: Format, project: Project, media: MediaMap, o: ExportOptions): Promise<string | null> {
  const base = slugify(project.title);
  const images = await stepImages(project, media);
  const fonts = format === "markdown" ? new Map<string, LoadedFont>() : await libraryFonts(o);

  if (format === "markdown") {
    const md = exportMarkdown(project, { stepNumbers: o.showStepNumbers });
    if (images.size === 0) {
      const path = await save({ defaultPath: `${base}.md`, filters: [{ name: "Markdown", extensions: ["md"] }] });
      if (!path) return null;
      await writeFile(path, strToU8(md));
      return path;
    }
    // Markdown references images/step-NN.png, so ship manual.md + images/ together as a zip.
    const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { "manual.md": strToU8(md) };
    for (const p of planSteps(project)) {
      const img = images.get(p.step.id);
      if (img && p.imageName) files[`images/${p.imageName}`] = [img, { level: 0 }];
    }
    const path = await save({ defaultPath: `${base}-markdown.zip`, filters: [{ name: "Zip archive", extensions: ["zip"] }] });
    if (!path) return null;
    await writeFile(path, zipSync(files));
    return path;
  }

  if (format === "html") {
    const html = exportHtml(project, images, o, fonts);
    const path = await save({ defaultPath: `${base}.html`, filters: [{ name: "HTML", extensions: ["html"] }] });
    if (!path) return null;
    await writeFile(path, strToU8(html));
    return path;
  }

  const pdf = await exportPdf(project, images, o, fonts);
  const path = await save({ defaultPath: `${base}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }] });
  if (!path) return null;
  await writeFile(path, pdf);
  return path;
}
