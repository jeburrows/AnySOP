import { describe, expect, it } from "vitest";
import { emptyHistory, record, redo, undo } from "../src/lib/history";

describe("history", () => {
  it("undoes and redoes, and a new edit clears redo", () => {
    let h = emptyHistory<number>();
    h = record(h, 1); // 1 -> 2
    h = record(h, 2); // 2 -> 3
    const u = undo(h, 3)!;
    expect(u.value).toBe(2);
    const r = redo(u.history, 2)!;
    expect(r.value).toBe(3);
    const u2 = undo(u.history, 2)!;
    expect(u2.value).toBe(1);
    expect(record(u2.history, 1).future).toEqual([]);
  });
  it("returns null when there is nothing to do and caps the stack", () => {
    expect(undo(emptyHistory<number>(), 0)).toBeNull();
    expect(redo(emptyHistory<number>(), 0)).toBeNull();
    let h = emptyHistory<number>();
    for (let i = 0; i < 150; i++) h = record(h, i, 100);
    expect(h.past.length).toBe(100);
  });
});
