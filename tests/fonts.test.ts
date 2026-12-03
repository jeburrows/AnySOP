import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { analyzeFontFiles, faceBytes, fontKey, isValidFontName, sniffFormat } from "../src/lib/export/fonts";
import { DEFAULT_EXPORT } from "../src/lib/export/options";
import { exportPdf } from "../src/lib/export/pdf";
import { exportHtml } from "../src/lib/export/html";

const b = (...n: number[]) => new Uint8Array(n);

describe("font files", () => {
  it("recognises TrueType/OpenType and explains anything else", () => {
    expect(sniffFormat(b(0, 1, 0, 0, 9))).toEqual({ format: "ttf" });
    expect(sniffFormat(new TextEncoder().encode("OTTOxx"))).toEqual({ format: "otf" });
    expect(sniffFormat(new TextEncoder().encode("wOF2xx"))).toMatchObject({ error: expect.stringContaining(".woff") });
    expect(sniffFormat(new TextEncoder().encode("ttcfxx"))).toMatchObject({ error: expect.stringContaining(".ttc") });
    expect(sniffFormat(b(1, 2, 3, 4))).toHaveProperty("error");
  });
  it("reports unreadable files by name", () => {
    const r = analyzeFontFiles([{ name: "bad.ttf", bytes: b(0, 1, 0, 0, 1, 2, 3) }, { name: "x.woff2", bytes: new TextEncoder().encode("wOF2") }]);
    expect(r.fonts).toEqual([]);
    expect(r.errors.map((e) => e.split(":")[0])).toEqual(["bad.ttf", "x.woff2"]);
  });
  it("falls back across styles and validates names", () => {
    const f = { name: "X", faces: [{ weight: 400 as const, italic: false, format: "ttf" as const, bytes: b(1) }, { weight: 700 as const, italic: false, format: "ttf" as const, bytes: b(2) }] };
    expect(faceBytes(f, 700, false)).toEqual(b(2));
    expect(faceBytes(f, 700, true)).toEqual(b(2)); // no bold italic: bold upright
    expect(faceBytes(f, 400, true)).toEqual(b(1));
    expect(fontKey("  Inter ")).toBe("inter");
    expect(isValidFontName('Bad"Name')).toBe(false);
    expect(isValidFontName("Space Grotesk")).toBe(true);
  });

  // Real font files, when the machine has them (skipped otherwise).
  const dir = "/usr/share/fonts/truetype/dejavu";
  const have = existsSync(`${dir}/DejaVuSans.ttf`) && existsSync(`${dir}/DejaVuSans-Bold.ttf`);
  it.skipIf(!have)("groups files into a family, picks Regular/Bold, and embeds it in PDF and HTML", async () => {
    const load = (n: string) => ({ name: n, bytes: new Uint8Array(readFileSync(`${dir}/${n}`)) });
    const { fonts, errors } = analyzeFontFiles([load("DejaVuSans.ttf"), load("DejaVuSans-Bold.ttf")]);
    expect(errors).toEqual([]);
    expect(fonts).toHaveLength(1);
    expect(fonts[0].name).toBe("DejaVu Sans");
    expect(fonts[0].faces.map((f) => `${f.weight}${f.italic ? "i" : ""}`)).toEqual(["400", "700"]);
    const choice = { family: "custom" as const, custom: "DejaVu Sans" };
    const o = { ...DEFAULT_EXPORT, fonts: { headline: choice, subHeadline: choice, body: choice } };
    const project = { title: "Ünïcode ✓ title", description: "", steps: [{ id: "a", level: 1, title: "Čtení", instructions: "**bold** and *italic* text", instructionsPosition: "below" as const, image: null, annotations: [] }] };
    const map = new Map([["dejavu sans", fonts[0]]]);
    const pdf = await exportPdf(project as never, new Map(), o, map);
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
    expect(exportHtml(project as never, new Map(), o, map)).toContain('--f-head: "DejaVu Sans"');
  });
});
