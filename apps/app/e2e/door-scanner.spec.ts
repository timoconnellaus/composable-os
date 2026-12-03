// The door scanner (block `ticketing-native-scanner`) says the amount owing once (issue #694): the
// host's check-in message says only that a balance is owing, and the screen words the amount from
// `balanceOwing` with the display helpers. Drawn from its preview in apps/screens (three scans: the
// third is let in with £300.00 owing), served here by the screens' own Vite on a port of its own.
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import { scene } from "./factory-scene.ts";

const PORT = Number(process.env.E2E_SCREENS_PORT ?? 5185);
const SCREENS = resolve(import.meta.dirname, "../../screens");
const PREVIEW = `http://localhost:${PORT}/?block=ticketing-native-scanner`;

let server: ViteDevServer | null = null;

test.beforeAll(async () => {
  server = await createServer({
    root: SCREENS,
    configFile: resolve(SCREENS, "vite.config.ts"),
    server: { port: PORT, strictPort: true },
    logLevel: "warn",
  });
  await server.listen();
});

test.afterAll(async () => {
  await server?.close();
});

async function scan(page: Page) {
  await page.getByText("Point the camera").click();
}

test("the door shows the amount owing once", { tag: "@phone" }, async ({ page }) => {
  await page.goto(PREVIEW);
  await expect(page.getByText("Let in on this device: 0")).toBeVisible();

  await scene(page, "Jordan Lee has paid in full: let in, and nothing is owing", async () => {
    await scan(page);
    await expect(page.getByText("Valid: Jordan Lee. Let them in.")).toBeVisible();
    await expect(page.getByText(/Owing/)).toHaveCount(0);
    await expect(page.getByText(/balance/i)).toHaveCount(0);
  });

  await scene(page, "The next scan, Maya Patel, has paid too", async () => {
    await page.getByText("Scan the next").click();
    await scan(page);
    await expect(page.getByText("Valid: Maya Patel. Let them in.")).toBeVisible();
    await expect(page.getByText("Let in on this device: 2")).toBeVisible();
    await expect(page.getByText(/Owing/)).toHaveCount(0);
  });

  await scene(page, "Chris Okafor owes £300.00: let in, and the amount shows once", async () => {
    await page.getByText("Scan the next").click();
    await scan(page);
    const result = page.getByRole("alert");
    await expect(result).toContainText("Valid: Chris Okafor. Let them in. A balance is owing.");
    await expect(page.getByText("Owing: £300.00")).toBeVisible();
    const words = (await result.innerText()) ?? "";
    expect(words.match(/300/g)).toHaveLength(1);
    expect(words).not.toContain("GBP");
  });
});
