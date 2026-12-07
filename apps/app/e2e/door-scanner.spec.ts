// The door scanner's result card (block `ticketing-native-scanner`) says each thing once (COS-17):
// the verdict, who it is, and what is owing, in its own panel; a refusal keeps the host's reason;
// and "Scan the next" sits one card gap below the last thing on the card. The amount is worded from
// `balanceOwing` with the display helpers, once (issue #694). Drawn from its preview in apps/screens
// (seven scans: two paid, £300.00 owing, no name with £45.00 owing, then used, void and unknown),
// served here by the screens' own Vite on a port of its own.
import { resolve } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import { scene } from "./factory-scene.ts";

const PORT = Number(process.env.E2E_SCREENS_PORT ?? 5185);
const SCREENS = resolve(import.meta.dirname, "../../screens");
const PREVIEW = `http://localhost:${PORT}/?block=ticketing-native-scanner`;
/** The card's gap (`theme.space.lg`). */
const CARD_GAP = 24;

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

const card = (page: Page) => page.getByRole("alert");

/** Scans the next ticket, first clearing the card if one is showing. */
async function scan(page: Page) {
  const next = page.getByText("Scan the next");
  if (await next.count()) await next.click();
  await page.getByText("Point the camera").click();
  await expect(card(page)).toBeVisible();
}

/** The card's words, a line each, in order. */
async function lines(result: Locator): Promise<string[]> {
  return (await result.innerText())
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The space between the bottom of the last thing on the card and the top of its button. */
async function gapAboveButton(result: Locator): Promise<number> {
  return result.evaluate((el) => {
    const button = el.querySelector('[role="button"]') as HTMLElement;
    let bottom = el.getBoundingClientRect().top;
    for (const node of Array.from(el.querySelectorAll("*"))) {
      if (node === button || node.contains(button) || button.contains(node)) continue;
      const box = node.getBoundingClientRect();
      if (box.height > 0) bottom = Math.max(bottom, box.bottom);
    }
    return Math.round(button.getBoundingClientRect().top - bottom);
  });
}

test("the door's card says each thing once", { tag: "@phone" }, async ({ page }) => {
  await page.goto(PREVIEW);
  await expect(page.getByText("Let in on this device: 0")).toBeVisible();

  await scene(page, "Jordan Lee has paid in full: Let in, the name, and the button", async () => {
    await scan(page);
    expect(await lines(card(page))).toEqual(["Let in", "Jordan Lee", "Scan the next"]);
    expect(await gapAboveButton(card(page))).toBe(CARD_GAP);
  });

  await scene(page, "Maya Patel has paid too", async () => {
    await scan(page);
    expect(await lines(card(page))).toEqual(["Let in", "Maya Patel", "Scan the next"]);
    await expect(page.getByText("Let in on this device: 2")).toBeVisible();
  });

  await scene(page, "Chris Okafor owes £300.00: it shows once, in its own panel", async () => {
    await scan(page);
    const result = card(page);
    expect(await lines(result)).toEqual([
      "Let in",
      "Chris Okafor",
      "Owing",
      "£300.00",
      "Scan the next",
    ]);
    for (const repeated of ["Valid", "Let them in", "A balance is owing"]) {
      await expect(result).not.toContainText(repeated);
    }
    const words = await result.innerText();
    expect(words.match(/300/g)).toHaveLength(1);
    expect(words).not.toContain("GBP");

    // The amount at the heading's size and weight, on a panel of its own inside the green card.
    const verdict = result.getByText("Let in", { exact: true });
    const amount = result.getByText("£300.00");
    const style = (l: Locator) =>
      l.evaluate((el) => {
        const s = getComputedStyle(el);
        return { size: s.fontSize, weight: s.fontWeight };
      });
    expect(await style(amount)).toEqual(await style(verdict));
    const panel = result.getByLabel("Owing £300.00");
    const background = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await background(panel)).toBe("rgb(255, 255, 255)");
    expect(await background(result)).not.toBe(await background(panel));
    expect(await gapAboveButton(result)).toBe(CARD_GAP);
  });

  await scene(page, "A ticket with no name owes £45.00: no empty line for the name", async () => {
    await scan(page);
    const result = card(page);
    expect(await lines(result)).toEqual(["Let in", "Owing", "£45.00", "Scan the next"]);
    // The verdict, the Owing panel and the button: nothing else, not even an empty line.
    expect(await result.locator(":scope > *").count()).toBe(3);
    expect(await gapAboveButton(result)).toBe(CARD_GAP);
  });

  await scene(page, "A used ticket is refused with who checked it in and when", async () => {
    await scan(page);
    const result = card(page);
    expect(await lines(result)).toEqual([
      "Not valid",
      "Already checked in at 09:02 by Sam Rivera.",
      "Scan the next",
    ]);
    expect(await gapAboveButton(result)).toBe(CARD_GAP);
  });

  await scene(page, "A void ticket is refused with the host's reason", async () => {
    await scan(page);
    expect(await lines(card(page))).toEqual([
      "Not valid",
      "This ticket was cancelled or refunded. It is not valid.",
      "Scan the next",
    ]);
    expect(await gapAboveButton(card(page))).toBe(CARD_GAP);
  });

  await scene(page, "An unknown code is refused with the host's reason", async () => {
    await scan(page);
    expect(await lines(card(page))).toEqual([
      "Not valid",
      "No ticket has this code. Check it was scanned whole, or look the buyer up.",
      "Scan the next",
    ]);
    expect(await gapAboveButton(card(page))).toBe(CARD_GAP);
    await expect(page.getByText("Let in on this device: 4")).toBeVisible();
  });
});
