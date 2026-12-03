import { describe, expect, it } from "vitest";
import { applyEdit, continueList, formatEdit, type Format } from "../src/lib/mdFormat";

/** Apply a format to text where [..] marks the selection; returns the result with the new selection marked the same way. */
const run = (f: Format, marked: string) => {
  const s = marked.indexOf("["), e = marked.indexOf("]") - 1;
  const text = marked.replace("[", "").replace("]", "");
  const ed = formatEdit(f, text, s, e);
  const out = applyEdit(text, ed);
  return out.slice(0, ed.selStart) + "[" + out.slice(ed.selStart, ed.selEnd) + "]" + out.slice(ed.selEnd);
};

describe("inline formatting", () => {
  it("wraps and unwraps bold", () => {
    expect(run("bold", "click [Settings] now")).toBe("click **[Settings]** now");
    expect(run("bold", "click **[Settings]** now")).toBe("click [Settings] now");
    expect(run("bold", "click [**Settings**] now")).toBe("click [Settings] now");
  });
  it("inserts a placeholder when nothing is selected", () => {
    expect(run("bold", "a [] b")).toBe("a **[bold text]** b");
    expect(run("code", "a [] b")).toBe("a `[code]` b");
  });
  it("keeps surrounding whitespace outside the markers", () => {
    expect(run("italic", "go [Network ]now")).toBe("go *[Network]* now");
  });
  it("tells italic from bold", () => {
    expect(run("italic", "**[x]**")).toBe("***[x]***"); // adds italic on top of bold
    expect(run("italic", "*[x]*")).toBe("[x]");
  });
  it("uses a fenced block for multi-line code", () => {
    expect(applyEdit("a\nb", formatEdit("code", "a\nb", 0, 3))).toBe("```\na\nb\n```");
  });
  it("builds links around text or a pasted URL", () => {
    expect(run("link", "see [the docs] here")).toBe("see [the docs]([https://]) here");
    expect(run("link", "see [https://x.io] here")).toBe("see [[link text]](https://x.io) here");
    expect(run("link", "see [] here")).toBe("see [link text]([https://]) here");
  });
});

describe("lists", () => {
  it("bullets and un-bullets the selected lines", () => {
    expect(run("ul", "[one\ntwo]")).toBe("[- one\n- two]");
    expect(run("ul", "[- one\n- two]")).toBe("[one\ntwo]");
  });
  it("numbers lines and converts between list kinds", () => {
    expect(run("ol", "[a\n\nb]")).toBe("[1. a\n\n2. b]");
    expect(run("ol", "[- a\n- b]")).toBe("[1. a\n2. b]");
  });
  it("works from a collapsed cursor on one line", () => {
    const t = "x\nhello", ed = formatEdit("ul", t, 4, 4);
    expect(applyEdit(t, ed)).toBe("x\n- hello");
    expect(ed.selStart).toBe(ed.selEnd);
  });
});

describe("Enter in a list", () => {
  it("continues bullets and increments numbers", () => {
    const a = continueList("- one", 5)!;
    expect(applyEdit("- one", a)).toBe("- one\n- ");
    expect(applyEdit("1. one", continueList("1. one", 6)!)).toBe("1. one\n2. ");
  });
  it("ends the list on an empty item and ignores normal lines", () => {
    expect(applyEdit("- one\n- ", continueList("- one\n- ", 8)!)).toBe("- one\n");
    expect(continueList("plain", 5)).toBeNull();
  });
});

import { indentEdit, wantsIndent } from "../src/lib/mdFormat";
describe("indent", () => {
  it("nests and un-nests list lines", () => {
    const t = "- one\n- two";
    const e = indentEdit(t, 8, 8, 1)!;
    expect(applyEdit(t, e)).toBe("- one\n    - two");
    const back = indentEdit(applyEdit(t, e), 10, 10, -1)!;
    expect(applyEdit(applyEdit(t, e), back)).toBe(t);
    expect(indentEdit(t, 0, 0, -1)).toBeNull();
  });
  it("only grabs Tab on list lines or multi-line selections", () => {
    expect(wantsIndent("plain text", 3, 3)).toBe(false);
    expect(wantsIndent("- item", 3, 3)).toBe(true);
    expect(wantsIndent("a\nb", 0, 3)).toBe(true);
  });
});
