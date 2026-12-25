// The look a gym chose for its app (native-base/mode.ts) is worn in place of the one brand.ts was
// built with. The theme is fixed as it loads, so each case loads it afresh.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppMode } from "../native-base/mode.ts";

const load = async (built: object, chosen: AppMode | null) => {
  vi.resetModules();
  vi.doMock("../brand.ts", () => ({ brand: built }));
  (await import("../native-base/mode.ts")).wearMode(chosen);
  return (await import("../native-base/theme.ts")).theme;
};
afterEach(() => {
  vi.doUnmock("../brand.ts");
  vi.resetModules();
});

describe("light or dark", () => {
  const gym = { product: { name: "Gym", mode: "light" } };

  it("wears the look the gym chose, and brand.ts's when it never did", async () => {
    const built = await load(gym, null);
    expect(built.dark).toBe(false);
    const dark = await load(gym, "dark");
    expect(dark.dark).toBe(true);
    expect(dark.color.background).not.toBe(built.color.background);
    expect((await load({ product: { name: "Gym", mode: "dark" } }, "light")).dark).toBe(false);
  });
});
