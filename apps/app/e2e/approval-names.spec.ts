// Issue #695, one journey: Today's approval card ("Waiting for you") names each record the way the
// record's page does, never by its id (U14). An MCP agent moves a shop variant to another item;
// the card says which variant and which items, in words, and approving it moves the variant.
import { type APIRequestContext, expect, type Locator, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";
import { open, unique } from "./helpers.ts";
import { call, connectApp } from "./mcp.ts";

/** A record id (`rec_01M8…`), whole or shortened: never on a person's screen. */
const ID_TEXT = /\b[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{4}/;

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

async function expectNoIds(card: Locator) {
  await expect(card).not.toContainText(ID_TEXT);
  await expect(card).not.toContainText("shop.variant");
  await expect(card).not.toContainText("shop.item");
}

test("Today's approval card names the variant and the items, never their ids", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const tee = unique("Club tee ");
  const hoodie = unique("Club hoodie ");
  const variantName = `${tee}, M`;
  // Unique per run, so the card is this run's even when an earlier run's still waits.
  const reason = `${variantName} is sold as part of the hoodie range now`;
  let variantId = "";
  let hoodieId = "";

  await scene(page, "A shop variant an agent wants moved to another item", async () => {
    await op(page.request, "extension.install", { id: "shop", shipped: true }, false);
    const from = await op<{ id: string }>(page.request, "record.create", {
      object: "shop.item",
      values: { name: tee, slug: tee.toLowerCase().replace(/[^a-z0-9]+/g, "-") },
    });
    const to = await op<{ id: string }>(page.request, "record.create", {
      object: "shop.item",
      values: { name: hoodie, slug: hoodie.toLowerCase().replace(/[^a-z0-9]+/g, "-") },
    });
    variantId = (
      await op<{ id: string }>(page.request, "record.create", {
        object: "shop.variant",
        values: { item: from.id, name: variantName, option1: "M", price: 35 },
      })
    ).id;
    const app = await connectApp(page, baseURL ?? "");
    // Which item a variant belongs to waits for a person (the Shop's `personApproves`).
    hoodieId = to.id;
    const queued = await call(app.client, "call_operation", {
      name: "record.update",
      input: { object: "shop.variant", id: variantId, values: { item: to.id } },
      reason,
    });
    expect(queued.status).toBe("pending_approval");
    // The variant's own page: the name the card must use for it.
    await open(page, `/x/shop.variant/${variantId}`);
    await expect(page.getByRole("heading", { name: variantName })).toBeVisible({ timeout: 30_000 });
  });

  // Found by its reason; once decided the card folds its changes away, so it is held by its id.
  let card = page.getByTestId("change-set").filter({ hasText: reason });

  await scene(page, "Today's card names the variant and both items in words", async () => {
    await open(page, "/");
    await expect(card).toBeVisible({ timeout: 30_000 });
    // The title names the variant (COS-13); the preview says what changes, not which.
    await expect(card.getByText(`Update variant ${variantName}`, { exact: true })).toBeVisible();
    await expect(card.getByTestId("change-preview")).toContainText(`Item${tee} → ${hoodie}`);
    await expectNoIds(card);
  });

  await scene(page, "Approving it moves the variant to the hoodie", async () => {
    card = page.locator(`[data-change-set="${await card.getAttribute("data-change-set")}"]`);
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card.getByTestId("decision-result")).toContainText("Applied 1 change");
    await expectNoIds(card);
    const after = await op<{ values: { item: string } }>(page.request, "record.get", {
      object: "shop.variant",
      id: variantId,
    });
    expect(after.values.item).toBe(hoodieId);
  });
});
