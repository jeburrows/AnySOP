import { describe, expect, it } from "vitest";
import { newProject, newStep, type Step } from "../src/lib/model";
import { deserializeProject, serializeProject } from "../src/lib/persist";
import { indentStep, moveStep, moveSubtree, normalizeLevels, numberSteps, outdentStep } from "../src/lib/steps";

const mk = (id: string, level: number): Step => ({ ...newStep(level), id });
const ids = (s: Step[]) => s.map((x) => x.id).join(",");

describe("numbering", () => {
  it("numbers nested steps as an outline", () => {
    const steps = [mk("a", 1), mk("b", 2), mk("c", 2), mk("d", 3), mk("e", 1), mk("f", 2)];
    expect(numberSteps(steps)).toEqual(["1", "1.1", "1.2", "1.2.1", "2", "2.1"]);
  });
});

describe("levels", () => {
  it("cannot indent the first step or jump two levels", () => {
    let steps = [mk("a", 1), mk("b", 1)];
    expect(indentStep(steps, "a").map((s) => s.level)).toEqual([1, 1]);
    steps = indentStep(steps, "b");
    expect(steps.map((s) => s.level)).toEqual([1, 2]);
    steps = indentStep(steps, "b");
    expect(steps.map((s) => s.level)).toEqual([1, 2]);
  });
  it("outdent never goes below 1", () => {
    expect(outdentStep([mk("a", 1)], "a")[0].level).toBe(1);
  });
  it("normalizes after a move that would orphan a deep step", () => {
    const steps = [mk("a", 1), mk("b", 2), mk("c", 1)];
    const moved = moveStep(steps, "b", "a"); // b now first
    expect(ids(moved)).toBe("b,a,c");
    expect(moved.map((s) => s.level)).toEqual([1, 1, 1]);
    expect(normalizeLevels([mk("x", 3)])[0].level).toBe(1);
  });
});

describe("moveSubtree", () => {
  const base = () => [mk("a", 1), mk("a1", 2), mk("b", 1), mk("b1", 2), mk("b2", 2), mk("c", 1)];
  it("moves a parent with its children down", () => {
    expect(ids(moveSubtree(base(), "a", 1))).toBe("b,b1,b2,a,a1,c");
  });
  it("moves a parent with its children up", () => {
    expect(ids(moveSubtree(base(), "c", -1))).toBe("a,a1,c,b,b1,b2");
  });
  it("is a no-op at the edges", () => {
    expect(ids(moveSubtree(base(), "a", -1))).toBe("a,a1,b,b1,b2,c");
    expect(ids(moveSubtree(base(), "c", 1))).toBe("a,a1,b,b1,b2,c");
  });
});

describe("persistence", () => {
  it("round-trips a project with media through .anysop bytes", () => {
    const p = newProject();
    p.title = "Reset a password";
    p.steps[0].title = "Open **Settings**";
    p.steps[0].image = { mediaId: "m1", width: 10, height: 20, alt: "" };
    const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const bytes = serializeProject(p, { m1: png, orphan: new Uint8Array([9]) });
    const out = deserializeProject(bytes);
    expect(out.project).toEqual(p);
    expect(Object.keys(out.media)).toEqual(["m1"]);
    expect(Array.from(out.media.m1)).toEqual(Array.from(png));
  });
  it("rejects step and annotation ids that could break out of HTML/SVG attributes", () => {
    const evil = 'x"><img src=x onerror=alert(1)>';
    const badStep = newProject();
    badStep.steps[0].id = evil;
    expect(() => deserializeProject(serializeProject(badStep, {}))).toThrow(/step id/);
    const badAnn = newProject();
    badAnn.steps[0].annotations = [{ kind: "blur", id: evil } as never];
    expect(() => deserializeProject(serializeProject(badAnn, {}))).toThrow(/annotation id/);
  });
  it("rejects step levels that are not whole numbers from 1 to 5", () => {
    for (const bad of ['1"><b>', 0, 6, 1.5, NaN, null]) {
      const p = newProject();
      (p.steps[0] as { level: unknown }).level = bad;
      expect(() => deserializeProject(serializeProject(p, {}))).toThrow(/step level/);
    }
  });
  it("rejects files without project.json", () => {
    expect(() => deserializeProject(serializeProject(newProject(), {}).slice(0, 0))).toThrow();
  });
});
