import { describe, expect, it } from "vitest";
import { inkOn, mix, ratio, rgba } from "./color";

describe("canvas colours", () => {
  it("reads the short form the CSS build writes", () => {
    expect(rgba("#fff", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
    expect(mix("#000000", "#fff", 0.5)).toBe("#808080");
    expect(mix("#12968f", "#fff", 0.3)).toBe(mix("#12968f", "#ffffff", 0.3));
  });

  it("leaves what is not a hex colour alone", () => {
    expect(mix("teal", "#ffffff", 0.3)).toBe("teal");
    expect(rgba("teal", 0.3)).toBe("teal");
  });

  it("picks the ink that reads better", () => {
    expect(ratio("#000000", "#ffffff")).toBeCloseTo(21);
    expect(inkOn("#ffffff")).toBe("#000000");
    expect(inkOn("#1c1e23")).toBe("#ffffff");
  });
});
