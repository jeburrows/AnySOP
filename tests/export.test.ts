import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newStep, type Project, type Step } from "../src/lib/model";
import { exportMarkdown } from "../src/lib/export/markdown";
import { exportHtml } from "../src/lib/export/html";
import { exportPdf } from "../src/lib/export/pdf";
import { DEFAULT_EXPORT, type ExportOptions } from "../src/lib/export/options";

// --- tiny PNG encoder for test fixtures (gradient so it's visible in the rendered PDF)
function crc32(buf: Uint8Array) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function png(w: number, h: number, rgb: [number, number, number]) {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * (w * 3 + 1) + 1 + x * 3;
    const t = (x / w + y / h) / 2;
    raw[o] = rgb[0] * (1 - t) + 255 * t; raw[o + 1] = rgb[1] * (1 - t) + 255 * t; raw[o + 2] = rgb[2] * (1 - t) + 255 * t;
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

const mk = (p: Partial<Step>): Step => ({ ...newStep(), ...p });
const project: Project = {
  version: 1, id: "p", title: "Reset a user's password", description: "Follow these steps to reset a **user password** in the admin portal.\n\nYou need *admin* rights.",
  steps: [
    mk({ id: "a", level: 1, title: "Open the **Admin** portal", instructions: "Go to `https://admin.example.com` and sign in.\n\n- Use your work email\n- Approve the MFA prompt", image: { mediaId: "m", width: 640, height: 360, alt: "Admin portal" } }),
    mk({ id: "b", level: 2, title: "Find the user", instructions: "Type the name in the search box.\n\n1. Click **Users**\n2. Search\n3. Select the row", instructionsPosition: "below", image: { mediaId: "m", width: 640, height: 360, alt: "" } }),
    mk({ id: "c", level: 1, title: "", instructions: "Click **Reset password** → confirm. Résumé café ✓ 日本", }),
  ],
};
const images = new Map([["a", png(640, 360, [37, 99, 235])], ["b", png(640, 360, [16, 185, 129])]]);

describe("markdown", () => {
  it("emits numbered nested headings with images in the right position", () => {
    const out = exportMarkdown(project);
    expect(out).toContain("# Reset a user's password");
    expect(out).toContain("## 1. Open the **Admin** portal");
    expect(out).toContain("### 1.1. Find the user");
    expect(out).toContain("## Step 2");
    const b = out.slice(out.indexOf("### 1.1."));
    expect(b.indexOf("![")).toBeLessThan(b.indexOf("Type the name")); // image below? no: "below" means instructions below image
    expect(out).toContain("![Admin portal](images/step-01.png)");
    expect(out).toContain("![Find the user](images/step-02.png)");
    expect(exportMarkdown(project, { stepNumbers: false })).toContain("## Open the **Admin** portal");
  });
});

describe("html", () => {
  const opts: ExportOptions = { ...DEFAULT_EXPORT, footerText: "Acme IT <internal>" };
  it("is self-contained, escapes text and renders markdown", () => {
    const html = exportHtml(project, images, opts);
    expect(html).toContain("<title>Reset a user&quot;s password".replace("&quot;", "'"));
    expect(html).toContain("<strong>user password</strong>");
    expect(html).toContain("data:image/png;base64,");
    expect(html).toContain("Acme IT &lt;internal&gt;");
    expect(html).toContain('id="step-a"');
    expect(html).not.toMatch(/<script/i);
    writeFileSync("/tmp/sop-test.html", html);
  });
  it("does not allow raw HTML from instructions", () => {
    const p = { ...project, steps: [mk({ instructions: "<script>alert(1)</script>" })] };
    expect(exportHtml(p, new Map(), DEFAULT_EXPORT)).not.toContain("<script>alert");
    // ids are escaped in attributes even if a hostile id gets past load-time validation
    p.steps[0].id = 'x"><img src=y onerror=alert(1)>';
    const h = exportHtml(p, new Map(), DEFAULT_EXPORT);
    expect(h).not.toContain("<img src=y");
    expect(h).toContain("x&quot;&gt;&lt;img");
  });
});

describe("pdf", () => {
  it.each(["clean", "modern", "corporate", "technical"] as const)("builds a valid PDF (%s)", async (template) => {
    const logo = { png: png(120, 40, [200, 30, 60]), width: 120, height: 40 };
    const bytes = await exportPdf(project, images, { ...DEFAULT_EXPORT, template, accent: template === "corporate" ? "#1e3a5f" : "#2563eb", footerText: "Acme IT - Internal", logo, fonts: { headline: { family: template === "technical" ? "mono" : "sans", custom: "" }, subHeadline: { family: "sans", custom: "" }, body: { family: template === "technical" ? "mono" : "sans", custom: "" } } });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(2000);
    writeFileSync(`/tmp/sop-test-${template}.pdf`, bytes);
  });
  it("survives text the standard fonts cannot encode, and long content paginates", async () => {
    const long = Array.from({ length: 60 }, (_, i) => `Paragraph ${i} ` + "lorem ipsum dolor sit amet ".repeat(12)).join("\n\n");
    const p = { ...project, steps: [mk({ title: "Emoji 🎉 test", instructions: long }), ...project.steps] };
    const bytes = await exportPdf(p, images, DEFAULT_EXPORT);
    const { PDFDocument } = await import("pdf-lib");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(3);
  });
});

import { exportHtml as html2 } from "../src/lib/export/html";
import { customFontNames, resolveColors } from "../src/lib/export/options";

describe("layouts, colors, fonts", () => {
  const many: Project = {
    ...project,
    steps: Array.from({ length: 6 }, (_, i) => mk({ id: `s${i}`, title: `Step title ${i + 1}`, instructions: "Do the thing.\n\n- one\n- two", image: { mediaId: "m", width: 640, height: 360, alt: "" } })),
  };
  const imgs = new Map(many.steps.map((s, i) => [s.id, png(640, 360, [(i * 40) % 255, 120, 200])] as [string, Uint8Array]));
  const pages = async (layout: ExportOptions["layout"]) => {
    const { PDFDocument } = await import("pdf-lib");
    const bytes = await exportPdf(many, imgs, { ...DEFAULT_EXPORT, layout });
    writeFileSync(`/tmp/sop-layout-${layout}.pdf`, bytes);
    return (await PDFDocument.load(bytes)).getPageCount();
  };
  it("one step per page gives at least one page per step; condensed is shortest", async () => {
    const [c, t, p] = [await pages("condensed"), await pages("together"), await pages("perPage")];
    expect(p).toBeGreaterThanOrEqual(6);
    expect(c).toBeLessThanOrEqual(t);
    expect(t).toBeLessThanOrEqual(p);
    expect(c).toBeLessThan(p);
  });
  it("applies colors: overrides win, template/accent supply the rest", () => {
    const base = { ...DEFAULT_EXPORT, accent: "#FF4F00" };
    expect(resolveColors(base)).toMatchObject({ title: "#FF4F00", headline: "#FF4F00", subHeadline: "#FF4F00", body: "#1f2937" });
    expect(resolveColors({ ...base, colors: { headline: "#112233" } }).title).toBe("#112233"); // no band: title follows headline
    expect(resolveColors({ ...base, template: "corporate" }).title).toBe("#ffffff");
    expect(resolveColors({ ...base, template: "corporate", colors: { headline: "#112233", title: "#abcdef" } })).toMatchObject({ title: "#abcdef", headline: "#112233" });
    expect(resolveColors({ ...base, colors: { subHeadline: "#112233", body: "junk" } })).toMatchObject({ subHeadline: "#112233", body: "#1f2937" });
  });
  it("puts colors, layout rules and per-role fonts into the HTML", () => {
    const g = (name: string) => ({ name, faces: [{ weight: 400 as const, italic: false, format: "ttf" as const, bytes: new Uint8Array([1, 2, 3]) }] });
    const fonts = { headline: { family: "custom" as const, custom: "Space Grotesk" }, subHeadline: { family: "custom" as const, custom: "Inter" }, body: { family: "custom" as const, custom: "Space Grotesk" } };
    const out = html2(many, imgs, { ...DEFAULT_EXPORT, layout: "perPage", template: "corporate", colors: { headline: "#123456", subHeadline: "#654321", title: "#abcdef" }, fonts },
      new Map([["space grotesk", g("Space Grotesk")], ["inter", g("Inter")]]));
    expect(out).toContain("--c-head: #123456");
    expect(out).toContain("--c-sub: #654321");
    expect(out).toContain("--c-title: #abcdef");
    expect(out).toContain("break-after: page");
    expect(out).toContain('--f-head: "Space Grotesk", -apple-system');
    expect(out).toContain('--f-sub: "Inter", -apple-system');
    expect(out).toContain('--f-body: "Space Grotesk"');
    expect(out.match(/@font-face\{font-family:"Space Grotesk"/g)?.length).toBe(1); // shared fonts embed once
    expect(out).toContain('@font-face{font-family:"Inter"');
    expect(out).toContain('format("truetype")');
    const bad = { ...DEFAULT_EXPORT, fonts: { ...DEFAULT_EXPORT.fonts, body: { family: "custom" as const, custom: "bad;name" } } };
    expect(customFontNames(bad)).toEqual([]);
    expect(customFontNames({ ...DEFAULT_EXPORT, fonts })).toEqual(["Space Grotesk", "Inter"]);
    expect(html2(many, imgs, { ...DEFAULT_EXPORT, layout: "together" })).toContain("break-inside: avoid");
  });
});

describe("screenshot alignment", () => {
  const one: Project = { ...project, steps: [mk({ id: "s1", title: "Shot", image: { mediaId: "m", width: 640, height: 360, alt: "" } })] };
  const im = new Map([["s1", png(640, 360, [30, 120, 200])]]);
  it("centers screenshots in HTML only when asked", () => {
    expect(html2(one, im, { ...DEFAULT_EXPORT, imageAlign: "center" })).toContain("text-align: center;");
    expect(html2(one, im, DEFAULT_EXPORT)).not.toMatch(/\.shot \{[^}]*text-align/);
  });
  it("moves the image right in the PDF when centered", async () => {
    const small = new Map([["s1", png(200, 120, [30, 120, 200])]]); // narrower than the column
    const { PDFArray, PDFDocument, PDFName, decodePDFRawStream } = await import("pdf-lib");
    const imageX = async (align: "left" | "center") => {
      const doc = await PDFDocument.load(await exportPdf(one, small, { ...DEFAULT_EXPORT, imageAlign: align, imageRadius: "none" }));
      const node = doc.context.lookup(doc.getPage(0).node.get(PDFName.of("Contents")));
      const streams = node instanceof PDFArray ? node.asArray().map((r) => doc.context.lookup(r)) : [node];
      const text = streams.map((st) => new TextDecoder("latin1").decode(decodePDFRawStream(st as never).decode())).join("\n");
      // pdf-lib draws an image as: translate to (x, y), then scale to (width, height), then Do
      const m = /1 0 0 1 ([\d.]+) [\d.]+ cm\s+1 0 0 1 0 0 cm\s+([\d.]+) 0 0 [\d.]+ 0 0 cm\s+1 0 0 1 0 0 cm\s+\/\S+ Do/.exec(text);
      return { x: Number(m![1]), w: Number(m![2]) };
    };
    const [l, c] = [await imageX("left"), await imageX("center")];
    expect(l.x).toBe(54); // page margin
    expect(c.x).toBeCloseTo(54 + (612 - 108 - c.w) / 2, 1);
    expect(c.x).toBeGreaterThan(l.x);
  });
});

describe("screenshot corners", () => {
  const one: Project = { ...project, steps: [mk({ id: "s1", title: "Shot", image: { mediaId: "m", width: 640, height: 360, alt: "" } })] };
  const im = new Map([["s1", png(640, 360, [30, 120, 200])]]);
  it("sets the radius in HTML", () => {
    expect(html2(one, im, { ...DEFAULT_EXPORT, imageRadius: "large" })).toContain("border-radius: 20px;");
    expect(html2(one, im, { ...DEFAULT_EXPORT, imageRadius: "none" })).toContain("border-radius: 0px;");
  });
  it("clips the image to a rounded path in the PDF, and only then", async () => {
    const { PDFDocument, PDFName } = await import("pdf-lib");
    const stream = async (imageRadius: ExportOptions["imageRadius"]) => {
      const bytes = await exportPdf(one, im, { ...DEFAULT_EXPORT, imageRadius });
      if (imageRadius === "large") writeFileSync("/tmp/sop-rounded.pdf", bytes);
      const doc = await PDFDocument.load(bytes);
      const { PDFArray, decodePDFRawStream } = await import("pdf-lib");
      const node = doc.context.lookup(doc.getPage(0).node.get(PDFName.of("Contents")));
      const streams = node instanceof PDFArray ? node.asArray().map((r) => doc.context.lookup(r)) : [node];
      return streams.map((st) => new TextDecoder("latin1").decode(decodePDFRawStream(st as never).decode())).join("\n");
    };
    const rounded = await stream("large"), square = await stream("none");
    expect(rounded).toMatch(/ c\n/); // curve segments
    expect(rounded).toMatch(/W\nn\n/); // clip
    expect(square).not.toMatch(/W\nn\n/);
  });
});

describe("modern template", () => {
  it("emits modern HTML styling and works in every layout (with and without step numbers)", async () => {
    for (const layout of ["condensed", "together", "perPage"] as const) {
      for (const showStepNumbers of [false, true]) {
        const o = { ...DEFAULT_EXPORT, template: "modern" as const, layout, showStepNumbers };
        const h = exportHtml(project, images, o);
        expect(h).toContain("tpl-modern");
        expect(h).toContain("border-radius: 18px");
        const pdf = await exportPdf(project, images, o);
        expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
      }
    }
  });
});
