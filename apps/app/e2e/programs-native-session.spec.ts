import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { scene } from "./scene.ts";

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
    "When an exercise is opened and a set logged, then the rest counts along the foot, on the session too, and the session still reads 2 Mar 2026",
    async () => {
      await page.getByRole("button", { name: /^Romanian deadlift/ }).click();
      await page.getByRole("button", { name: "Log set 2", exact: true }).click();
      await expect(page.getByRole("checkbox", { name: /^2 /, checked: true })).toBeVisible();
      await expect(page.getByRole("timer", { name: /^Rest \d+:\d{2}$/ })).toBeVisible();
      await page.getByRole("button", { name: "Back to Session", exact: true }).click();
      await expect(page.getByText("Strength Base · 8 weeks · 2 Mar 2026")).toBeVisible();
      await expect(page.getByRole("timer", { name: /^Rest \d+:\d{2}$/ })).toBeVisible();
      await page.getByRole("button", { name: "Skip rest", exact: true }).click();
      await expect(page.getByRole("timer")).toHaveCount(0);
    },
  );

  await scene(
    page,
    "When a done set is opened and its effort raised, then the set says so and is saved",
    async () => {
      await page.getByRole("button", { name: /^Romanian deadlift/ }).click();
      await page.getByRole("checkbox", { name: /^1 /, checked: true }).click();
      await expect(page.getByRole("heading", { name: "Set 1" })).toBeVisible();
      const effort = page.getByRole("slider", { name: "Effort" });
      const before = Number((await effort.textContent())?.match(/\d+/)?.[0]);
      await page.getByRole("button", { name: "Increase Effort" }).click();
      await expect(effort).toHaveText(new RegExp(`^${before + 1}\\s*RPE$`));
      await page.getByRole("button", { name: "Save set 1" }).click();
      await expect(page.getByRole("heading", { name: "Romanian deadlift" })).toBeVisible();
      await expect(page.getByRole("checkbox", { name: /^1 /, checked: true })).toBeVisible();
      await page.getByRole("button", { name: "Back to Session", exact: true }).click();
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
      await expect(page.getByRole("checkbox", { name: /^1 /, checked: true })).toBeVisible();
      await expect(page.getByRole("checkbox", { checked: false })).toHaveCount(0);
      await page.getByRole("button", { name: "Back to Session", exact: true }).click();
    },
  );

  await scene(
    page,
    "When Finish session is pressed with sets not done, then it asks, and Keep going goes back",
    async () => {
      await page.getByRole("button", { name: "Finish session" }).click();
      await expect(page.getByRole("heading", { name: "Finish?" })).toBeVisible();
      await expect(page.getByText("Not done")).toBeVisible();
      await page.getByRole("button", { name: "Keep going" }).click();
      await expect(page.getByText("Lower body A").first()).toBeVisible();
    },
  );
});
