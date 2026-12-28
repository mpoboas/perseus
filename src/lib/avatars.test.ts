import { describe, expect, it } from "vitest";
import { shouldAsk } from "./avatars";

type Asked = Parameters<typeof shouldAsk>[0];
const A = "a".repeat(40);
const B = "b".repeat(40);

describe("asking about a picture", () => {
  it("asks once while the answer is on its way", () => {
    const m: Asked = new Map();
    expect(shouldAsk(m, "x@y.z", A, 0)).toBe(true);
    expect(shouldAsk(m, "x@y.z", B, 1e9)).toBe(false);
  });

  it("tries another commit after one that led nowhere, not the same one", () => {
    const m: Asked = new Map();
    shouldAsk(m, "x@y.z", A, 0);
    m.get("x@y.z")!.next = 20;
    expect(shouldAsk(m, "x@y.z", B, 10)).toBe(false);
    expect(shouldAsk(m, "x@y.z", A, 30)).toBe(false);
    expect(shouldAsk(m, "x@y.z", B, 30)).toBe(true);
  });

  it("asks without a commit too, for the user's own picture", () => {
    expect(shouldAsk(new Map(), "x@y.z", null, 0)).toBe(true);
  });
});
