import type { Page } from "@playwright/test";
import { test } from "@playwright/test";

// One scene of a factory walkthrough (docs/factory/README.md): an agreed example, captioned on
// screen while it is acted out, so the owner can follow the recording. Outside a walkthrough it
// is a plain `test.step`.
export async function scene(page: Page, example: string, act: () => Promise<void>) {
  await test.step(example, async () => {
    if (process.env.FACTORY_VIDEO === "1") {
      await page.evaluate((text) => {
        let el = document.getElementById("factory-caption");
        if (!el) {
          el = document.createElement("div");
          el.id = "factory-caption";
          el.setAttribute(
            "style",
            "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;padding:10px 14px;border-radius:8px;background:rgba(17,17,17,.88);color:#fff;font:600 15px/1.35 system-ui,sans-serif;pointer-events:none",
          );
          document.body.appendChild(el);
        }
        el.textContent = text;
      }, example);
      await page.waitForTimeout(1200);
    }
    await act();
  });
}
