import { describe, expect, it } from "vitest";
import { normalizeSvg, svgIntrinsicSize } from "../src/lib/svg";

describe("svg helpers", () => {
  it("reads width/height, viewBox and defaults", () => {
    expect(svgIntrinsicSize('<svg width="120" height="40"></svg>')).toEqual({ width: 120, height: 40 });
    expect(svgIntrinsicSize('<svg viewBox="0 0 200 50"></svg>')).toEqual({ width: 200, height: 50 });
    expect(svgIntrinsicSize('<svg width="100" viewBox="0 0 200 50"></svg>')).toEqual({ width: 100, height: 25 });
    expect(svgIntrinsicSize('<svg width="100%" height="100%"></svg>')).toEqual({ width: 300, height: 150 });
    expect(svgIntrinsicSize('<svg stroke-width="9" viewBox="0 0 10 10"></svg>')).toEqual({ width: 10, height: 10 });
  });
  it("adds xmlns, size and viewBox without touching the body", () => {
    const out = normalizeSvg('<?xml version="1.0"?><svg viewBox="0 0 200 50" width="10pt"><rect width="5" height="5"/></svg>', 1024, 256);
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out).toContain('width="1024" height="256"');
    expect(out).toContain('viewBox="0 0 200 50"');
    expect(out).toContain('<rect width="5" height="5"/>');
    expect(out.match(/width=/g)?.length).toBe(2); // root width + the rect's own
  });
  it("keeps an existing xmlns and handles self-closing roots", () => {
    const out = normalizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"/>', 100, 50);
    expect(out.match(/xmlns=/g)?.length).toBe(1);
    expect(out).toContain('viewBox="0 0 20 10"');
    expect(() => normalizeSvg("hello", 1, 1)).toThrow();
  });
});
