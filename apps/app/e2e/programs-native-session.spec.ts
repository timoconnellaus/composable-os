import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";

// A member's training session on a phone (block programs-native-session) as the docs' pictures
// draw it: through react-native-web, from its preview, on apps/screens' own Vite server
// (issue #693). The preview's session is Lower body A, of Strength Base · 8 weeks, on 2026-03-02.
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
let base = "";
let close: (() => Promise<void>) | null = null;

test.beforeAll(async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: `${ROOT}apps/screens/vite.config.ts`,
    root: `${ROOT}apps/screens`,
    server: { port: 0, strictPort: false, hmr: false, watch: null },
    logLevel: "warn",
  });
  await server.listen();
  const address = server.httpServer?.address();
  base = `http://localhost:${typeof address === "object" && address ? address.port : 4323}`;
  close = () => server.close();
});

test.afterAll(async () => {
  await close?.();
});

test("the training session writes its date as people read it", { tag: "@phone" }, async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto(`${base}/?block=programs-native-session`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
    timeout: 60_000,
  });

  await scene(
    page,
    "Given a member's session on 2 March 2026, when it opens, then its subtitle reads Strength Base · 8 weeks · 2 Mar 2026",
    async () => {
      await expect(page.getByText("Lower body A").first()).toBeVisible();
      await expect(page.getByText("Strength Base · 8 weeks · 2 Mar 2026")).toBeVisible();
    },
  );

  await scene(page, "Then the date is never shown in its raw form", async () => {
    await expect(page.getByText("2026-03-02")).toHaveCount(0);
    await expect(page.getByText(/\d{4}-\d{2}-\d{2}/)).toHaveCount(0);
  });

  await scene(
    page,
    "When a set's effort is chosen and the set ticked, then the rest timer starts and the date still reads 2 Mar 2026",
    async () => {
      const effort = page.getByRole("button", { name: /^RPE, set \d+$/ }).first();
      await effort.click();
      await page.getByRole("button", { name: "Effort 8" }).first().click();
      await expect(page.getByRole("button", { name: /^RPE @8, set \d+$/ }).first()).toBeVisible();
      await page
        .getByRole("checkbox", { name: /^Set \d+ done$/, checked: false })
        .first()
        .click();
      await expect(page.getByText(/\d+ s rest/)).toBeVisible();
      await expect(page.getByText("Strength Base · 8 weeks · 2 Mar 2026")).toBeVisible();
    },
  );

  await scene(
    page,
    "When an exercise whose sets are all done is opened, then its sets show, ticked",
    async () => {
      await page
        .getByRole("button", { name: /Back squat/ })
        .first()
        .click();
      await expect(
        page.getByRole("checkbox", { name: "Set 1 done", checked: true }).first(),
      ).toBeVisible();
    },
  );
});
