// Stage 84 step 1, one journey: a visitor opens the shop, picks a hoodie's size, puts it in the
// basket and reaches the payment provider's (fake) page. The Shop's web blocks are mounted where
// they sit (`/blocks`, development only), calling the host's HTTP surface from the browser as the
// public, as a client's own site calls it through the typed client; the basket is kept in the
// browser's storage between the pages, as on the site.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;

test("a visitor picks a hoodie's size, puts it in the basket and reaches the payment page", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const origin = new URL(baseURL ?? "").origin;
  // Staff: the Shop on, a currency, this site allowed back from the provider, the fake provider.
  await op(page.request, "extension.install", { id: "shop", shipped: true }, false);
  await op(page.request, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await op(page.request, "integration.setVendor", { vendor: "payments", enabled: true });
  const connections = await op<{ items: { id: string; vendor: string; status: string }[] }>(
    page.request,
    "connection.list",
    {},
  );
  let payments = connections.items.find(
    (c) => c.vendor === "payments" && c.status === "active",
  )?.id;
  if (!payments) {
    payments = (
      await op<{ connection: { id: string } }>(page.request, "connection.create", {
        vendor: "payments",
        scope: "org",
      })
    ).connection.id;
  }
  await op(page.request, "connection.bindResource", {
    id: payments,
    url: "payments://merchant/fake",
  });

  // Staff: a hoodie in three sizes, stock in each, published, sold online and at the desk.
  const name = unique("Hoodie ");
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const item = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.item",
    values: { name, slug, whereSold: "both", category: "Clothing", option1Name: "Size" },
  });
  for (const size of ["S", "M", "L"]) {
    const variant = await op<{ id: string }>(page.request, "record.create", {
      object: "shop.variant",
      values: { item: item.id, name: `${name}, ${size}`, option1: size, price: 70 },
    });
    await op(page.request, "stock.opening", {
      object: "shop.variant",
      id: variant.id,
      quantity: 5,
    });
  }
  await op(page.request, "record.publish", { object: "shop.item", id: item.id });

  // The visitor: no session, so the public.
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const shopper = await visitor.newPage();
  try {
    // The shop: the hoodie's tile links to its page.
    await shopper.goto(block("shop-items", "ShopItems"));
    const tile = shopper.getByRole("link", { name: new RegExp(name) });
    await expect(tile).toBeVisible({ timeout: 30_000 });
    await expect(tile).toHaveAttribute("href", `/shop/${slug}`);
    await expect(tile).toContainText("$70.00");

    // The item: pick M, put one in the basket.
    await shopper.goto(block("shop-item", "ShopItem", { slug }));
    await expect(shopper.getByRole("heading", { name })).toBeVisible({ timeout: 30_000 });
    await shopper.getByRole("radio", { name: "M", exact: true }).click();
    await shopper.getByRole("button", { name: "Add to basket" }).click();
    await expect(shopper.getByRole("status")).toContainText(`1 × ${name}, M added`);

    // The basket, priced by the host.
    await shopper.goto(block("shop-basket", "Basket"));
    await expect(shopper.getByText(`${name}, M`, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(shopper.getByText("Goods: $70.00")).toBeVisible();

    // Checkout: collect at the gym, an email, then the provider's page.
    await shopper.goto(
      block("shop-checkout", "Checkout", { signedIn: false, returnUrl: `${origin}/blocks` }),
    );
    await shopper.getByRole("radio", { name: /Collect at the business/ }).click();
    await shopper.getByLabel(/Email/).fill(`${unique("visitor")}@buyers.test`);
    await expect(shopper.getByText("Total $70.00")).toBeVisible({ timeout: 30_000 });
    await shopper.getByRole("button", { name: "Pay", exact: true }).click();
    await expect(shopper.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
      timeout: 30_000,
    });
  } finally {
    await visitor.close();
  }
});
