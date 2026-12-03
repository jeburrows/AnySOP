import { describe, expect, it } from "vitest";
import { normalizeHex } from "../src/lib/hex";

describe("normalizeHex", () => {
  it("accepts 3- and 6-digit hex with or without #, and rejects the rest", () => {
    expect(normalizeHex("#FF4F00")).toBe("#ff4f00");
    expect(normalizeHex("ff4f00")).toBe("#ff4f00");
    expect(normalizeHex(" #f40 ")).toBe("#ff4400");
    for (const bad of ["", "#12", "#12345", "#1234567", "#ggg", "red"]) expect(normalizeHex(bad)).toBeNull();
  });
});
