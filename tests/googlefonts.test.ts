import { describe, expect, it } from "vitest";
import { faceBytes, loadGoogleFont, parseFontCss, pickFace } from "../src/lib/export/googleFonts";

const css = (family: string, rows: { subset: string; style: string; weight: number; id: string }[]) =>
  rows.map((r) => `/* ${r.subset} */\n@font-face {\n  font-family: '${family}';\n  font-style: ${r.style};\n  font-weight: ${r.weight};\n  font-display: swap;\n  src: url(https://fonts.gstatic.com/s/x/${r.id}.woff2) format('woff2');\n  unicode-range: U+0000-00FF;\n}`).join("\n");

const sample = css("Inter", [
  { subset: "latin-ext", style: "normal", weight: 400, id: "ext400" },
  { subset: "latin", style: "normal", weight: 400, id: "n400" },
  { subset: "latin", style: "normal", weight: 700, id: "n700" },
  { subset: "latin", style: "italic", weight: 400, id: "i400" },
]);

describe("google fonts", () => {
  it("parses faces and picks the Latin ones", () => {
    const faces = parseFontCss(sample);
    expect(faces).toHaveLength(4);
    expect(pickFace(faces, 400, false)?.url).toContain("n400");
    expect(pickFace(faces, 700, false)?.url).toContain("n700");
    expect(pickFace(faces, 400, true)?.url).toContain("i400");
    expect(pickFace(faces, 700, true)).toBeNull(); // no bold italic in this family
  });

  const fake = (table: Record<string, { status: number; body?: string }>) => async (url: string) => {
    const hit = Object.entries(table).find(([k]) => url.includes(k));
    const r = hit?.[1] ?? { status: 404 };
    return { ok: r.status === 200, status: r.status, text: async () => r.body ?? "", arrayBuffer: async () => new TextEncoder().encode(url).buffer as ArrayBuffer };
  };

  it("downloads the faces and falls back for missing styles", async () => {
    const f = await loadGoogleFont("Inter", fake({ "css2?family=Inter": { status: 200, body: sample }, "gstatic": { status: 200 } }));
    expect(f.name).toBe("Inter");
    expect(f.faces.map((x) => `${x.weight}${x.italic ? "i" : ""}`).sort()).toEqual(["400", "400i", "700"]);
    expect(new TextDecoder().decode(faceBytes(f, 700, true))).toContain("n700"); // bold italic -> bold
    expect(new TextDecoder().decode(faceBytes(f, 400, true))).toContain("i400");
  });

  it("tries simpler requests when the family lacks italics, and reports unknown fonts", async () => {
    const regularOnly = css("Pacifico", [{ subset: "latin", style: "normal", weight: 400, id: "p400" }]);
    const f = await loadGoogleFont("Pacifico", fake({ "ital,wght": { status: 400 }, ":wght@400;700": { status: 400 }, "family=Pacifico&display": { status: 200, body: regularOnly }, "gstatic": { status: 200 } }));
    expect(f.faces).toHaveLength(1);
    await expect(loadGoogleFont("Nope Font", fake({}))).rejects.toThrow(/not found/);
    await expect(loadGoogleFont("bad;name", fake({}))).rejects.toThrow(/valid font name/);
    await expect(loadGoogleFont("Offline Font", async () => { throw new Error("Failed to fetch"); })).rejects.toThrow(/Could not reach Google Fonts/);
  });
});
