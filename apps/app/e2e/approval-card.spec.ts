// COS-13: the approval card in a reviewer's words, on Today (mockup A, a day's-work screen). One
// count of changes on the tile, the section heading and the sidebar; approving turns the card into
// its outcome, said once, in place: no buttons, no toast; at 390 its buttons are full width.
import { expect, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, isPhone, open } from "./helpers.ts";
import { seedChangeSet } from "./mcp.ts";

/** How many changes wait across the organisation, as the host counts them. */
async function hostCount(page: Page): Promise<number> {
  const response = await page.request.post("/api/v1/op/approval.list", {
    data: { status: "awaiting_review", limit: 1 },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: { pendingCount: number } };
  expect(response.status(), JSON.stringify(body).slice(0, 300)).toBe(200);
  return body.data?.pendingCount ?? Number.NaN;
}

/** The sidebar's count on Today's entry (opens and closes the drawer on a phone). */
async function sidebarCount(page: Page): Promise<string> {
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  const text = (await page.getByTestId("approvals-count").textContent()) ?? "";
  if (isPhone(page)) await page.keyboard.press("Escape");
  return text.trim();
}

test("the approval card counts changes, and becomes its outcome when approved", {
  tag: "@phone",
}, async ({ page, baseURL }) => {
  const first = await seedChangeSet(page, baseURL ?? "");
  await seedChangeSet(page, baseURL ?? "");
  await open(page, "/");
  const today = page.getByTestId("today");
  const waiting = today.getByRole("region", { name: "Waiting for you", exact: true });
  const tile = today.locator('[data-today-item="host.approvals"]');

  // One count, of changes, in all three places (example 8).
  await expect(async () => {
    const n = await hostCount(page);
    await expect(tile.locator("[data-today-value]")).toHaveText(String(n), { timeout: 2_000 });
    await expect(waiting.getByTestId("today-waiting-count")).toHaveText(
      `${n} change${n === 1 ? "" : "s"}`,
      { timeout: 2_000 },
    );
    expect(await sidebarCount(page)).toBe(String(n));
  }).toPass({ timeout: 30_000 });

  const card = waiting.getByRole("region", { name: new RegExp(first.title) });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toContainText("2 changes · 2 need review");
  // No risk key on the card: its titles say what will happen (examples 1 and 2).
  await expect(card.getByTestId("risk-phrase")).toHaveCount(0);
  await expect(card).not.toContainText(/bulk-write|destructive/);
  // The preview is in the app's own type (example 9).
  const preview = card.getByTestId("change-preview").first();
  await expect(preview).not.toHaveClass(/font-mono/);
  expect(await preview.locator(".font-mono").count()).toBe(0);

  // At 390 the buttons are full width, each a 44px target, with no sideways scroll (example 10).
  const approve = card.getByRole("button", { name: "Approve 2 changes" });
  if (isPhone(page)) {
    const header = await card.locator("header").boundingBox();
    const box = await approve.boundingBox();
    const reject = await card.getByRole("button", { name: "Reject all" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(reject?.height ?? 0).toBeGreaterThanOrEqual(44);
    // Together they span the header, less its padding.
    expect((box?.width ?? 0) + (reject?.width ?? 0)).toBeGreaterThan((header?.width ?? 0) - 60);
  }
  await expectNoHorizontalScroll(page);

  // Approving: the card at once loses its buttons, its counts say what happened, and the outcome
  // is said once, in the card and not as a toast (example 5).
  await approve.click();
  await card.getByRole("button", { name: "Confirm: approve 2 changes" }).click();
  await expect(card.getByTestId("decision-result")).toHaveText("Applied 2 changes.");
  // Said once, by the card: a toast would show within a moment of it, and none does.
  await page.waitForTimeout(1_000);
  // Counted once, not retried: a retried "none" would only wait for a toast to fade.
  expect(await page.getByText("Applied 2 changes.").count()).toBe(1);
  expect(await page.locator("[data-sonner-toast]").count()).toBe(0);
  await expect(card.getByRole("button", { name: /^Approve|^Reject/ })).toHaveCount(0);
  await expect(card.getByTestId("change-set-counts")).toHaveText("2 changes · 2 applied");
  await expect(card).not.toContainText("need review");
  // The changes are a tap away.
  await card.getByRole("button", { name: "Show changes" }).click();
  await expect(card.getByTestId("status-badge")).toHaveText(["Applied", "Applied"]);
  // The applied deletion still names its record, now in Trash, and never says its kind twice.
  const deleted = card.getByTestId("pending-action").filter({ hasText: /^Delete person/ });
  await expect(deleted).toContainText(`Delete person ${first.people[0]?.name}`);
  // biome-ignore lint/performance/useDomNodeTextContent: the words as shown
  expect(await card.innerText()).not.toMatch(/Person\s+Person/);
  await expectNoHorizontalScroll(page);
});
