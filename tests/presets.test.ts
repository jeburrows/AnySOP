import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT } from "../src/lib/export/options";
import { cleanName, fromSettings, loadLast, loadPresets, nameTaken, normalizeSettings, PRESETS_KEY, savePresets, saveLast, settingsKey, toSettings } from "../src/lib/export/presets";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("export presets", () => {
  const custom = {
    ...DEFAULT_EXPORT, template: "corporate" as const, layout: "perPage" as const, footerText: "Acme",
    fonts: { headline: { family: "custom" as const, custom: "Space Grotesk" }, subHeadline: { family: "custom" as const, custom: "Inter" }, body: { family: "custom" as const, custom: "JetBrains Mono" } },
    colors: { headline: "#112233" }, logo: { png: new Uint8Array([137, 80, 78, 71, 0, 255, 128]), width: 20, height: 10 },
  };
  it("round-trips settings, including the logo, and never stores the accent", () => {
    const s = toSettings(custom);
    expect(JSON.stringify(s)).not.toContain("accent");
    const back = fromSettings(JSON.parse(JSON.stringify(s)), "#00ff00");
    expect(back.accent).toBe("#00ff00");
    expect(back.fonts.subHeadline.custom).toBe("Inter");
    expect(Array.from(back.logo!.png)).toEqual([137, 80, 78, 71, 0, 255, 128]);
  });
  it("stores and reloads a list through storage", () => {
    const store = mem();
    expect(savePresets([{ id: "a", name: "IITG", settings: toSettings(custom) }], store)).toBe(true);
    const list = loadPresets(store);
    expect(list.map((p) => p.name)).toEqual(["IITG"]);
    expect(list[0].settings.layout).toBe("perPage");
    saveLast("a", list[0].settings, store);
    expect(loadLast(store).presetId).toBe("a");
  });
  it("survives corrupt or outdated data", () => {
    const store = mem();
    store.setItem(PRESETS_KEY, "{nope");
    expect(loadPresets(store)).toEqual([]);
    const s = normalizeSettings({ template: "x", layout: 5, font: "google", fonts: { body: { family: "comic", custom: "bad;name" }, headline: { family: "google", google: "Inter" }, subHeadline: { family: "custom", custom: "bad;name" } }, colors: { h1: "red", h2: "#abcdef", body: "#010203", zzz: "#000000" }, logo: { png: 5 } });
    expect(s.template).toBe("clean");
    expect(s.fonts.body).toEqual({ family: "sans", custom: "" });
    expect(s.fonts.headline).toEqual({ family: "sans", custom: "" }); // old Google Font choices fall back
    expect(s.fonts.subHeadline).toEqual({ family: "sans", custom: "" });
    expect(s.colors).toEqual({ subHeadline: "#abcdef", body: "#010203" }); // legacy h2 migrates, bad values drop
    expect(s.logo).toBeNull();
  });
  it("reports a storage failure instead of throwing", () => {
    expect(savePresets([], { getItem: () => null, setItem: () => { throw new Error("quota"); } })).toBe(false);
  });
  it("treats names case-insensitively", () => {
    const list = [{ id: "a", name: "IITG", settings: toSettings(custom) }];
    expect(nameTaken(list, "  iitg ")).toBe(true);
    expect(nameTaken(list, "iitg", "a")).toBe(false);
    expect(cleanName("  a   b ")).toBe("a b");
  });
});

describe("settingsKey", () => {
  it("is unchanged by a load/convert round trip (so a saved preset isn't shown as modified)", () => {
    const saved = normalizeSettings({ template: "modern", footerText: "Hi", colors: { body: "#112233" } });
    const roundTrip = toSettings(fromSettings(saved, "#2563eb"));
    expect(JSON.stringify(roundTrip)).not.toBe(JSON.stringify(saved)); // key order differs...
    expect(settingsKey(roundTrip)).toBe(settingsKey(saved)); // ...but the settings are the same
    expect(settingsKey({ ...saved, template: "clean" })).not.toBe(settingsKey(saved));
  });
});
