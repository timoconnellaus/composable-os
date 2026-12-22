import { describe, expect, it } from "vitest";
import { ownPath } from "../src/lib/own-path.ts";

describe("ownPath", () => {
  it("keeps a path of this site, with its query and fragment", () => {
    expect(ownPath("/people/per_1?tab=notes#latest")).toBe("/people/per_1?tab=notes#latest");
    expect(ownPath("/")).toBe("/");
  });

  it("answers / for nothing, and for what is not a path", () => {
    expect(ownPath(undefined)).toBe("/");
    expect(ownPath(null)).toBe("/");
    expect(ownPath("")).toBe("/");
    expect(ownPath("people")).toBe("/");
    expect(ownPath("https://example.com/")).toBe("/");
  });

  it("answers / for what a browser would take to another site", () => {
    for (const target of [
      "//example.com",
      "/\\example.com",
      "/\\/example.com",
      "/\t/example.com",
      "/\n/example.com",
      "/\r\\example.com",
      "/\t\\example.com/people",
    ]) {
      expect(ownPath(target), JSON.stringify(target)).toBe("/");
    }
  });

  it("keeps a path that only holds such characters later on", () => {
    expect(ownPath("/search?q=a//b")).toBe("/search?q=a//b");
    expect(ownPath("/a//b")).toBe("/a//b");
  });
});
