// Issue #744: on desktop, moveCard retries the drag until the card is in the target
// column, and never re-drags a drop that opened the "missing field" dialog. On phones it keeps
// using the card's "Move to" menu.
//
// A missed drop is made on purpose: a capture listener on window swallows the next N `drop`
// events before React's root listener sees them, as a board re-render between the card showing
// and the drag does in CI. Every drop that reaches the page is counted, lost or not.

import { seedRecordId } from "@composable-os/db/seed";
import { expect, type Page, test } from "@playwright/test";
import { isPhone, moveCard, open, unique } from "./helpers.ts";

const q = (value: unknown) => encodeURIComponent(JSON.stringify(value));
const stage = (key: string) => seedRecordId("deals", "stage", key);

declare global {
  interface Window {
    __i744: { lose: number; drops: number };
  }
}

/** Counts every drop, and swallows the next `lose` of them (a drag that missed). */
async function watchDrops(page: Page) {
  await page.addInitScript(() => {
    window.__i744 = { lose: 0, drops: 0 };
    window.addEventListener(
      "drop",
      (event) => {
        window.__i744.drops += 1;
        if (window.__i744.lose > 0) {
          window.__i744.lose -= 1;
          event.stopImmediatePropagation();
          event.stopPropagation();
        }
      },
      { capture: true },
    );
  });
}

const loseNextDrops = (page: Page, n: number) =>
  page.evaluate((count) => {
    window.__i744.lose = count;
  }, n);
const drops = (page: Page) => page.evaluate(() => window.__i744.drops);

async function createDeal(page: Page, name: string, value: string) {
  await open(page, "/x/deals.deal");
  await page.getByRole("button", { name: "New deal" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Name( \*)?$/).fill(name);
  await dialog.getByLabel(/^Value( \(optional\))?$/).fill(value);
  await dialog.getByRole("button", { name: "Create deal" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

/** The New business board, Lead, Won and Lost first, narrowed to deals whose name has `token`. */
async function openBoard(page: Page, token: string) {
  const layout = {
    groupBy: "stage",
    cardFields: ["value"],
    columnOrder: [stage("nbLead"), stage("nbWon"), stage("nbLost")],
  };
  const filter = { field: "name", op: "contains", value: token };
  await open(page, `/x/deals.deal?vt=board&layout=${q(layout)}&filter=${q(filter)}`);
  const board = page.getByTestId("board");
  const column = (key: string) => board.getByTestId(`board-column-${stage(key)}`);
  const cardIn = (key: string, name: string) =>
    column(key).getByTestId("board-card").filter({ hasText: name });
  const card = (name: string) => board.getByTestId("board-card").filter({ hasText: name });
  return { board, column, cardIn, card };
}

test.beforeEach(async ({ page }) => {
  await watchDrops(page);
});

test("a drag that lands the first time moves the card with one drop", async ({ page }) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given a deal in Lead on the desktop board, when moveCard drags it to Won and the drop lands, then the card is in Won and only one drop was made", async () => {
    const token = unique("i744a");
    const name = `Drag deal ${token}`;
    await createDeal(page, name, "1000");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await moveCard(page, card(name), column("nbWon"), "New business: Won");
    await expect(cardIn("nbWon", name)).toBeVisible();
    await expect(cardIn("nbLead", name)).toHaveCount(0);
    expect(await drops(page)).toBe(1);
  });
});

test("a drop the board missed is dragged again until the card is in the target column", async ({
  page,
}) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given the board re-renders and the first drop is lost, when moveCard drags a deal from Lead to Won, then it drags again and, when it returns, the card is already in Won", async () => {
    const token = unique("i744b");
    const name = `Missed deal ${token}`;
    await createDeal(page, name, "2000");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await loseNextDrops(page, 1);
    await moveCard(page, card(name), column("nbWon"), "New business: Won");
    // No waiting here: moveCard itself must not return before the card has landed.
    expect(await cardIn("nbWon", name).count()).toBe(1);
    expect(await drops(page)).toBe(2);
  });
});

test("two missed drops in a row still end with the card in the target column", async ({ page }) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given the first two drops are lost, when moveCard drags a deal from Lead to Won, then the third drag lands it in Won and it is no longer in Lead", async () => {
    const token = unique("i744c");
    const name = `Twice missed ${token}`;
    await createDeal(page, name, "3000");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await loseNextDrops(page, 2);
    await moveCard(page, card(name), column("nbWon"), "New business: Won");
    expect(await cardIn("nbWon", name).count()).toBe(1);
    await expect(cardIn("nbLead", name)).toHaveCount(0);
    expect(await drops(page)).toBe(3);
  });
});

test("a drop that opens the missing-field dialog is not dragged again", async ({ page }) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given a deal in Lead, when moveCard drags it to Lost (which needs a Lost reason), then it returns with the dialog open, made one drop, and the card stays in Lead until the dialog is answered", async () => {
    const token = unique("i744d");
    const name = `Lost deal ${token}`;
    await createDeal(page, name, "4000");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await moveCard(page, card(name), column("nbLost"), "Lost");
    const ask = page.getByTestId("missing-field-dialog");
    await expect(ask).toBeVisible();
    await expect(ask).toContainText("Lost needs Lost reason");
    expect(await drops(page)).toBe(1);
    await expect(cardIn("nbLead", name)).toBeVisible();
    // Answering the dialog moves it. The list may not open to a click that lands while the drop
    // is still settling: then it is opened from the keyboard, as the box has the focus.
    const reason = ask.getByRole("combobox");
    await reason.click();
    await expect(async () => {
      if (!(await page.getByRole("listbox").isVisible())) await reason.press("Enter");
      await expect(page.getByRole("option", { name: "Price" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await page.getByRole("option", { name: "Price" }).click();
    await ask.getByRole("button", { name: "Move" }).click();
    await expect(cardIn("nbLost", name)).toBeVisible();
    expect(await drops(page)).toBe(1);
  });
});

test("a missed drop onto a column that asks for a field drags again, then stops at the dialog", async ({
  page,
}) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given the first drop is lost, when moveCard drags a deal from Lead to Lost, then it drags a second time and returns with the missing-field dialog open, without a third drag", async () => {
    const token = unique("i744e");
    const name = `Lost retry ${token}`;
    await createDeal(page, name, "5000");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await loseNextDrops(page, 1);
    await moveCard(page, card(name), column("nbLost"), "Lost");
    await expect(page.getByTestId("missing-field-dialog")).toBeVisible();
    // Give a wrongly-running retry loop time to drag again before counting.
    await page.waitForTimeout(3_000);
    expect(await drops(page)).toBe(2);
    await expect(page.getByTestId("missing-field-dialog")).toHaveCount(1);
    await expect(cardIn("nbLead", name)).toBeVisible();
  });
});

test("the second move on the same board retries too", async ({ page }) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given two deals in Lead on one board, when each is moved to Won in turn and each one's first drop is lost, then both end in Won", async () => {
    const token = unique("i744f");
    const first = `First ${token}`;
    const second = `Second ${token}`;
    await createDeal(page, first, "600");
    await createDeal(page, second, "700");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", first)).toBeVisible();
    await expect(cardIn("nbLead", second)).toBeVisible();
    await loseNextDrops(page, 1);
    await moveCard(page, card(first), column("nbWon"), "New business: Won");
    expect(await cardIn("nbWon", first).count()).toBe(1);
    await loseNextDrops(page, 1);
    await moveCard(page, card(second), column("nbWon"), "New business: Won");
    expect(await cardIn("nbWon", second).count()).toBe(1);
    await expect(cardIn("nbLead", first)).toHaveCount(0);
    await expect(cardIn("nbLead", second)).toHaveCount(0);
    expect(await drops(page)).toBe(4);
  });
});

test("a drag that never lands fails instead of passing silently", async ({ page }) => {
  test.skip(isPhone(page), "desktop drag");
  await test.step("Given every drop is lost, when moveCard drags a deal from Lead to Won, then moveCard fails within its retry time and the card is still in Lead", async () => {
    const token = unique("i744g");
    const name = `Never lands ${token}`;
    await createDeal(page, name, "800");
    const { column, cardIn, card } = await openBoard(page, token);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await loseNextDrops(page, 1_000);
    const started = Date.now();
    let failed = false;
    try {
      await moveCard(page, card(name), column("nbWon"), "New business: Won");
    } catch {
      failed = true;
    }
    expect(failed, "moveCard returned although the card never reached Won").toBe(true);
    expect(Date.now() - started).toBeLessThan(60_000);
    expect(await drops(page)).toBeGreaterThan(1);
    await expect(cardIn("nbLead", name)).toBeVisible();
    await expect(cardIn("nbWon", name)).toHaveCount(0);
  });
});

test("on a phone the card moves through its Move menu, not a drag", { tag: "@phone" }, async ({
  page,
}) => {
  test.skip(!isPhone(page), "phone menu");
  await test.step("Given a deal in Lead on the phone board, when moveCard moves it to Won, then it uses the card's Move menu, no drop is made, and the card is in Won", async () => {
    const token = unique("i744h");
    const name = `Phone deal ${token}`;
    await createDeal(page, name, "900");
    const { cardIn, card, column } = await openBoard(page, token);
    await expect(card(name)).toBeVisible();
    await moveCard(page, card(name), column("nbWon"), "New business: Won");
    await expect(cardIn("nbWon", name)).toBeVisible();
    expect(await drops(page)).toBe(0);
  });
});
