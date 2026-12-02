import { describe, expect, it } from "vitest";
import { accentAsText, contrast, onAccent, parseHex, themeVars } from "../src/lib/theme";

describe("theme", () => {
  it("parses hex and rejects junk", () => {
    expect(parseHex("#FF4F00")).toEqual([255, 79, 0]);
    expect(parseHex("nope")).toBeNull();
  });
  it("picks the more readable text color on the accent", () => {
    expect(onAccent(parseHex("#FF4F00")!)).toBe("#111111");
    expect(onAccent(parseHex("#2563EB")!)).toBe("#ffffff");
    expect(onAccent(parseHex("#facc15")!)).toBe("#111111");
  });
  it("lightens a dark accent until it is readable as text on a dark background", () => {
    const dark = parseHex("#1e1e1e")!;
    const text = accentAsText(parseHex("#2563EB")!, dark);
    expect(contrast(parseHex(text)!, dark)).toBeGreaterThanOrEqual(4.5);
    expect(accentAsText(parseHex("#FF4F00")!, dark)).toBe("#ff4f00"); // already readable: unchanged
  });
  it("darkens a light accent on a white background", () => {
    const white = [255, 255, 255] as [number, number, number];
    expect(contrast(parseHex(accentAsText(parseHex("#facc15")!, white))!, white)).toBeGreaterThanOrEqual(4.5);
  });
  it("falls back to the default accent on invalid input", () => {
    expect(themeVars("garbage")["--accent"].toLowerCase()).toBe("#ff4f00");
  });
});
