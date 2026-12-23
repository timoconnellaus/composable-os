// The pure parts of the session's shared parts (native-base): how much of a rest bar is filled,
// and a timer dial's ring.
import { describe, expect, it } from "vitest";
import { restShare } from "../native-base/rest-bar.tsx";
import { dialGeometry } from "../native-base/timer-dial.tsx";

describe("restShare", () => {
  it("is the share of the rest still to run", () => {
    expect(restShare(150, 150)).toBe(1);
    expect(restShare(75, 150)).toBe(0.5);
    expect(restShare(0, 150)).toBe(0);
  });

  it("stays between nothing and all of it, whatever it is given", () => {
    expect(restShare(165, 150)).toBe(1);
    expect(restShare(-3, 150)).toBe(0);
    expect(restShare(10, 0)).toBe(0);
    expect(restShare(Number.NaN, 150)).toBe(0);
  });
});

describe("dialGeometry", () => {
  it("holds the whole ring back at the start and none of it at the end", () => {
    const start = dialGeometry(0, 260, 12);
    expect(start.radius).toBe(124);
    expect(start.offset).toBeCloseTo(start.length);
    expect(dialGeometry(1, 260, 12).offset).toBe(0);
    expect(dialGeometry(0.5, 260, 12).offset).toBeCloseTo(start.length / 2);
  });

  it("never draws past a full ring or before an empty one", () => {
    const { length } = dialGeometry(0);
    expect(dialGeometry(1.4).offset).toBe(0);
    expect(dialGeometry(-1).offset).toBeCloseTo(length);
    expect(dialGeometry(Number.NaN).offset).toBeCloseTo(length);
  });
});
