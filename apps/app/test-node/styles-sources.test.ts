// Every `@source` of the staff app's stylesheet reaches files: Tailwind 4 reads a glob that ends in a
// folder ("packs/*/blocks") as no file at all, and then no class a pack's block alone uses was in
// the app, so the blocks' fixed widths and phone layouts were lost (the exercise bank's rows,
// 2026-12-11). The pattern is checked with Tailwind's own scanner.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
// @tailwindcss/oxide is what @tailwindcss/vite scans with; reached through it.
const fromVite = createRequire(createRequire(import.meta.url).resolve("@tailwindcss/vite"));
const fromNode = createRequire(fromVite.resolve("@tailwindcss/node"));
const { Scanner } = fromNode("@tailwindcss/oxide") as {
  Scanner: new (options: {
    sources: { base: string; pattern: string; negated: boolean }[];
  }) => { scan(): string[]; files: string[] };
};

const sources = [...readFileSync(join(SRC, "styles.css"), "utf8").matchAll(/^@source "([^"]+)";/gm)]
  .map((m) => m[1] ?? "")
  .filter(Boolean);

describe("the staff app's stylesheet", () => {
  it("has sources", () => {
    expect(sources.length).toBeGreaterThan(1);
  });
  it.each(sources)("@source %s reaches files", (pattern) => {
    const scanner = new Scanner({
      sources: [{ base: dirname(join(SRC, "styles.css")), pattern, negated: false }],
    });
    scanner.scan();
    expect(scanner.files.length).toBeGreaterThan(0);
  });
  it("holds the classes of a pack's block (ProgramLine's columns)", () => {
    const pattern = sources.find((s) => s.includes("packs")) ?? "";
    const scanner = new Scanner({ sources: [{ base: SRC, pattern, negated: false }] });
    const classes = scanner.scan();
    expect(classes).toContain("w-95");
    expect(classes).toContain("w-57.5");
  });
});
