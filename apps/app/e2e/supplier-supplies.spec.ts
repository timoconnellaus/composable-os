// A supplier's Supplies tab (Shop's `supplierVariants`, ADR 0058): the variants whose usual supplier
// is this organisation, and "Link a variant" to point one at it. The search offers only the
// variants the person may change (`access.mine`); linking sets the variant's `supplier`
// (`record.update`), and the table shows it. One journey.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

test("staff link a variant to a supplier from its Supplies tab", async ({ page }) => {
  await op(page.request, "extension.install", { id: "shop", shipped: true }, false);
  const name = unique("Chalk ");
  const item = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.item",
    values: { name, whereSold: "both", category: "Clothing" },
  });
  await op(page.request, "record.create", {
    object: "shop.variant",
    values: { item: item.id, name: `${name}, Large`, price: 12 },
  });
  const supplier = await op<{ id: string }>(page.request, "organisation.create", {
    name: unique("Chalk Co "),
  });

  await open(page, `/organisations/${supplier.id}?tab=supplies`);
  const supplies = page.getByTestId("record-tab-supplies");
  await expect(supplies.getByText("No variants yet")).toBeVisible();
  await supplies.getByRole("button", { name: "Link a variant" }).click();
  await page.getByRole("combobox", { name: "Search for variant" }).fill(name);
  await page.getByRole("option", { name: `${name}, Large` }).click();

  const table = supplies.getByRole("table", { name: "Supplies" });
  await expect(table.getByRole("link", { name: `${name}, Large` })).toBeVisible();
});
