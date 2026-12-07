import type { Page } from "@playwright/test";
import { test } from "@playwright/test";
import { checkScene, checksOn, watchConsole } from "./screen-checks.ts";

// One scene of a journey: an agreed example, acted out as a `test.step`. With the screen checks
// on (SCREEN_CHECKS=1, screen-checks.ts) each scene is checked once it has acted.
const scenes = new WeakMap<Page, number>();

export async function scene(page: Page, example: string, act: () => Promise<void>) {
  await test.step(example, async () => {
    const checking = checksOn();
    if (checking) watchConsole(page);
    await act();
    if (checking) {
      const n = (scenes.get(page) ?? 0) + 1;
      scenes.set(page, n);
      await checkScene(page, example, n);
    }
  });
}
