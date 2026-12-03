import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";

// The door scanner (block ticketing-native-scanner) as the docs' pictures draw it: through
// react-native-web, from its preview, on apps/screens' own Vite server (issue #694). The preview
// scans three tickets; the third's order still owes £300.00.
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

const result = (page: Page) => page.getByRole("alert");
const scan = (page: Page) => page.getByText("Point the camera").first().click();
const next = (page: Page) => page.getByText("Scan the next").first().click();

test("the door scanner writes the amount owing once", { tag: "@phone" }, async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`${base}/?block=ticketing-native-scanner`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
    timeout: 60_000,
  });

  await scene(
    page,
    "Given the door scanner, when a ticket with nothing owing is scanned, then it says Let in and shows no amount",
    async () => {
      await scan(page);
      await expect(result(page)).toContainText("Let in");
      await expect(result(page)).toContainText("Jordan Lee");
      await expect(result(page)).not.toContainText(/£|GBP|Owing|owing/);
    },
  );

  await scene(
    page,
    "When the next ticket, also paid, is scanned, then it says Let in again with no amount",
    async () => {
      await next(page);
      await scan(page);
      await expect(result(page)).toContainText("Maya Patel");
      await expect(result(page)).not.toContainText(/£|GBP|Owing|owing/);
    },
  );

  await scene(
    page,
    "Given a ticket whose order still owes £300.00, when it is scanned, then it says Let in and shows the amount once, as £300.00",
    async () => {
      await next(page);
      await scan(page);
      await expect(result(page)).toContainText("Let in");
      await expect(result(page)).toContainText("Chris Okafor");
      await expect(result(page)).toContainText("£300.00");
      const words = await result(page).innerText();
      expect(words.match(/300/g) ?? []).toHaveLength(1);
      expect(words).not.toContain("GBP");
    },
  );

  await scene(
    page,
    "Then the check's message is shown without an amount, and the amount only on its own line",
    async () => {
      const message = result(page).getByText("Chris Okafor");
      await expect(message).toBeVisible();
      await expect(message).not.toContainText(/\d|£|GBP/);
      await expect(page.getByText("£300.00", { exact: false })).toHaveCount(1);
    },
  );

  await scene(
    page,
    "When Scan the next is pressed, then the result and its amount are cleared for the next ticket",
    async () => {
      await next(page);
      await expect(result(page)).toHaveCount(0);
      await expect(page.getByText(/£300\.00|GBP/)).toHaveCount(0);
      await expect(page.getByText("Let in on this device: 3")).toBeVisible();
    },
  );
});
