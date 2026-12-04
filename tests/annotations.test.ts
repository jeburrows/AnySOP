import { describe, expect, it } from "vitest";
import {
  annotationsToSvg, boundsOf, hitTest, isDegenerate, makeAnnotation, pick, sequenceNumbers, spanCorners, translate,
  type Annotation, type RectAnn, type TextAnn, DEFAULT_STYLE,
} from "../src/lib/annotations";

const mk = (kind: Parameters<typeof makeAnnotation>[0], id: string, x = 0, y = 0) =>
  makeAnnotation(kind, id, x, y, DEFAULT_STYLE);

describe("geometry", () => {
  it("spanCorners handles drags in any direction", () => {
    const r = spanCorners(mk("rect", "r") as RectAnn, 100, 100, 40, 160);
    expect([r.x, r.y, r.w, r.h]).toEqual([40, 100, 60, 60]);
  });
  it("hit-tests lines by distance and shapes by box; topmost wins", () => {
    const line = { ...(mk("line", "l") as Extract<Annotation, { kind: "line" }>), x1: 0, y1: 0, x2: 100, y2: 0 };
    expect(hitTest(line, 50, 3)).toBe(true);
    expect(hitTest(line, 50, 30)).toBe(false);
    const a = spanCorners(mk("rect", "a") as RectAnn, 0, 0, 50, 50);
    const b = spanCorners(mk("rect", "b") as RectAnn, 25, 25, 75, 75);
    expect(pick([a, b], 30, 30)?.id).toBe("b");
    expect(pick([a, b], 10, 10)?.id).toBe("a");
    expect(pick([a, b], 200, 200)).toBeNull();
  });
  it("translates every kind", () => {
    const line = { ...(mk("line", "l") as Extract<Annotation, { kind: "line" }>), x2: 10 };
    expect(translate(line, 5, 5)).toMatchObject({ x1: 5, y1: 5, x2: 15, y2: 5 });
    const seq = translate(mk("sequence", "s", 10, 10), 5, 0);
    expect(boundsOf(seq).x).toBeCloseTo(15 - (seq as { size: number }).size / 2);
  });
  it("flags accidental clicks as degenerate", () => {
    expect(isDegenerate(mk("rect", "r"))).toBe(true);
    expect(isDegenerate(mk("sequence", "s"))).toBe(false);
  });
});

describe("rendering", () => {
  it("numbers sequence badges in drawing order", () => {
    const anns = [mk("sequence", "a"), mk("rect", "r"), mk("sequence", "b")];
    expect([...sequenceNumbers(anns)]).toEqual([["a", 1], ["b", 2]]);
    const svg = annotationsToSvg(anns, "x.png", 100, 100);
    expect(svg).toContain(">1</text>");
    expect(svg).toContain(">2</text>");
  });
  it("escapes text and emits arrowheads and blur defs", () => {
    const t = { ...(mk("text", "t") as Extract<Annotation, { kind: "text" }>), text: "<b>&\"x\"" };
    const blur = spanCorners(mk("blur", "b") as Extract<Annotation, { kind: "blur" }> as never, 0, 0, 10, 10) as Annotation;
    const line = { ...(mk("line", "l") as Extract<Annotation, { kind: "line" }>), x2: 50 };
    const svg = annotationsToSvg([t, blur, line], "data:image/png;base64,AAA", 100, 100);
    expect(svg).toContain("&lt;b&gt;&amp;&quot;x&quot;");
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("<polygon");
    expect(svg).toContain("feGaussianBlur");
    expect(svg).toContain('clip-path="url(#blur-b-c)"');
  });
});

import { cropAnnotations } from "../src/lib/annotations";
describe("cropAnnotations", () => {
  it("shifts survivors into the cropped image and drops those outside", () => {
    const inside = spanCorners(mk("rect", "in") as RectAnn, 120, 120, 180, 160);
    const outside = spanCorners(mk("rect", "out") as RectAnn, 0, 0, 50, 50);
    const out = cropAnnotations([inside, outside], { x: 100, y: 100, w: 200, h: 200 });
    expect(out.map((a) => a.id)).toEqual(["in"]);
    expect(boundsOf(out[0])).toMatchObject({ x: 20, y: 20, w: 60, h: 40 });
  });
});

import { nearestIndex, sizeScale } from "../src/lib/annotations";
describe("size presets", () => {
  it("picks the nearest preset and knows which kinds have sizes", () => {
    expect(nearestIndex([2, 4, 6, 10, 14], 5)).toBe(1);
    expect(nearestIndex([2, 4, 6, 10, 14], 100)).toBe(4);
    expect(sizeScale("blur")).toBeNull();
    expect(sizeScale("text")?.key).toBe("size");
    expect(sizeScale(null)?.key).toBe("width");
  });
});

describe("size levels, arrows and text shadow", () => {
  it("one level index gives matching sizes for every tool", () => {
    const style = { color: "#000", level: 5 };
    const line = makeAnnotation("line", "l", 0, 0, style);
    const text = makeAnnotation("text", "t", 0, 0, style);
    expect(line.kind === "line" && line.width).toBe(14);
    expect(text.kind === "text" && text.size).toBe(58);
    expect(sizeScale("line")!.values).toHaveLength(6);
    expect(sizeScale("text")!.values).toHaveLength(6);
  });
  it("arrow tip sits on the endpoint and the shaft stops short of it", () => {
    const a = { ...mk("line", "a"), x1: 0, y1: 0, x2: 100, y2: 0, arrow: "end" as const, width: 5 };
    const svg = annotationsToSvg([a], "", 200, 200);
    expect(svg).toMatch(/<polygon points="100,0 /);
    const x2 = Number(/<line [^>]*x2="([\d.]+)"/.exec(svg)![1]);
    expect(x2).toBeLessThan(100);
  });
  it("text shadow adds a filter only when enabled", () => {
    const t = { ...(mk("text", "t") as TextAnn), shadow: true };
    expect(annotationsToSvg([t], "", 100, 100)).toContain('filter="url(#shadow-t)"');
    expect(annotationsToSvg([{ ...t, shadow: false }], "", 100, 100)).not.toContain("shadow-");
  });
});

describe("svg ids", () => {
  it("escapes annotation ids used in defs/filter references", () => {
    const evil = 'x"/><a href="https://e.example">';
    const svg = annotationsToSvg([mk("blur", evil), { ...(mk("text", evil) as TextAnn), shadow: true }], "data:x", 100, 100);
    expect(svg).not.toContain("<a href");
    expect(svg).toContain("&quot;");
  });
});
