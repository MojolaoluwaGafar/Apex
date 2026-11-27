import { describe, expect, it } from "vitest";
import { pileLimit } from "./pileLimit";

// minCol 150 + gap 12: 1000px wide fits 6 columns, 358px (a phone) fits 2.
describe("pileLimit", () => {
  it("shows everything when it fits in two rows", () => {
    expect(pileLimit(1000, 150, 12, 11, true)).toBe(11);
  });

  it("piles the overflow, keeping one cell for the pile and one for the trailing tile", () => {
    expect(pileLimit(1000, 150, 12, 14, true)).toBe(10);
    expect(pileLimit(1000, 150, 12, 14, false)).toBe(11);
  });

  it("uses three rows on narrow, two-column screens", () => {
    expect(pileLimit(358, 150, 12, 9, true)).toBe(4);
    expect(pileLimit(358, 150, 12, 5, true)).toBe(5);
  });

  it("always shows at least one card", () => {
    expect(pileLimit(100, 150, 12, 9, true)).toBe(1);
  });
});
