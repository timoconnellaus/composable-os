// Every pair of theme colours the native blocks draw together reaches its contrast (WCAG 2), on the
// platform's light brand and on a dark one.
import { describe, expect, it } from "vitest";
import { checkPairs } from "../native-base/contrast.ts";
import { coloursFor } from "../native-base/theme.ts";

const BRANDS = {
  light: { primary: "#18181b", onPrimary: "#fafafa", background: "#ffffff", text: "#18181b" },
  dark: { primary: "#fafafa", onPrimary: "#18181b", background: "#09090b", text: "#fafafa" },
};

describe("the native theme's contrast", () => {
  for (const [name, brand] of Object.entries(BRANDS))
    it(`reads on the ${name} brand`, () => {
      const failing = checkPairs(coloursFor(brand))
        .filter((p) => !p.ok)
        .map((p) => `${p.fg} on ${p.bg}: ${p.ratio.toFixed(2)} (needs ${p.min}, ${p.use})`);
      expect(failing).toEqual([]);
    });
});
