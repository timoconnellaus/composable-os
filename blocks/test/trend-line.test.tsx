// The trend line's geometry (native-base/trend-line.tsx): the oldest value at the left, the latest
// short of the right edge so its dot fits, the highest value at the top and the lowest at the foot.
import { describe, expect, it } from "vitest";
import { trendGeometry } from "../native-base/trend-line.tsx";

describe("trendGeometry", () => {
  it("spreads the values across the width, the latest 8 short of the edge", () => {
    const at = trendGeometry([60, 60, 65, 85], 326);
    expect(at.map((p) => Math.round(p.x))).toEqual([0, 106, 212, 318]);
  });

  it("puts the highest value at the top of the span and the lowest at its foot", () => {
    const at = trendGeometry([60, 85, 72.5], 326);
    expect(at.map((p) => p.y)).toEqual([84, 12, 48]);
  });

  it("draws a level line through the middle when every value is the same", () => {
    expect(trendGeometry([5, 5], 108).map((p) => p.y)).toEqual([48, 48]);
  });

  it("puts a single value where the latest goes", () => {
    expect(trendGeometry([5], 108)).toEqual([{ x: 100, y: 48 }]);
  });
});
