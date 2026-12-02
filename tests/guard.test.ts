import { beforeEach, describe, expect, it } from "vitest";
import { confirmUnsaved, useGuard, type Choice } from "../src/lib/guard";
import { useStore } from "../src/lib/store";
import { newProject } from "../src/lib/model";

const answer = async (c: Choice) => { await Promise.resolve(); useGuard.getState().resolve!(c); };

describe("unsaved-changes guard", () => {
  beforeEach(() => { useStore.getState().load(newProject(), {}, null); });
  it("lets you through without asking when nothing changed", async () => {
    let saved = 0;
    expect(await confirmUnsaved(async () => (saved++, true))).toBe(true);
    expect(saved).toBe(0);
    expect(useGuard.getState().resolve).toBeNull();
  });
  const dirty = () => useStore.getState().setTitle("changed");
  it("Cancel stops, Don't save continues without saving", async () => {
    dirty();
    let saved = 0;
    const p1 = confirmUnsaved(async () => (saved++, true)); await answer("cancel");
    expect(await p1).toBe(false);
    const p2 = confirmUnsaved(async () => (saved++, true)); await answer("discard");
    expect(await p2).toBe(true);
    expect(saved).toBe(0);
  });
  it("Save continues only when the save really happened", async () => {
    dirty();
    const ok = confirmUnsaved(async () => true); await answer("save");
    expect(await ok).toBe(true);
    const cancelledSave = confirmUnsaved(async () => false); await answer("save");
    expect(await cancelledSave).toBe(false);
    const failedSave = confirmUnsaved(async () => { throw new Error("disk full"); }); await answer("save");
    expect(await failedSave).toBe(false);
  });
  it("shares one dialog when asked twice at once", async () => {
    dirty();
    const a = confirmUnsaved(async () => true), b = confirmUnsaved(async () => true);
    expect(a).toBe(b);
    await answer("discard");
    expect(await a).toBe(true);
  });
});
