// Stage 84 step 1, one journey: a visitor opens the shop, picks a hoodie's size, puts it in the
// basket and reaches the payment provider's (fake) page. The Shop's web blocks are mounted where
// they sit (`/blocks`, development only), calling the host's HTTP surface from the browser as the
// public, as a client's own site calls it through the typed client; the basket is kept in the
// browser's storage between the pages, as on the site.
//
// Stage 86 step 2, the second journey: a paid order to post is on the staff's "Orders to send"
// (the queue pattern, U35) with its buyer and goods, packed on its row with Undo, and marked sent
// from the sheet with its courier and tracking number.
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from "@playwright/test";
import { open, unique, waitForScreen } from "./helpers.ts";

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
    await shopper.getByRole("radio", { name: /Collect at the gym/ }).click();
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

test("staff pack an order to send on its row, undo it, and mark it sent with courier and tracking", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const origin = new URL(baseURL ?? "").origin;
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
  // The business posts within its own country: the seeded Standard post, priced and turned on.
  const options = await op<{ items: { id: string }[] }>(page.request, "record.list", {
    object: "shop.delivery",
    filter: { field: "name", op: "eq", value: "Standard post" },
  });
  const post = options.items[0]?.id as string;
  await op(page.request, "record.update", {
    object: "shop.delivery",
    id: post,
    values: { countries: "AU", price: 10, active: true },
  });
  const name = unique("Shaker ");
  const item = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.item",
    values: {
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      whereSold: "both",
      category: "Gear",
    },
  });
  const variant = await op<{ id: string }>(page.request, "record.create", {
    object: "shop.variant",
    values: { item: item.id, name, price: 20 },
  });
  await op(page.request, "stock.opening", { object: "shop.variant", id: variant.id, quantity: 5 });
  await op(page.request, "record.publish", { object: "shop.item", id: item.id });

  // A visitor buys two, to be posted, and pays on the provider's (fake) page.
  const anonymous = await playwrightRequest.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const order = await op<{ id: string; token: string }>(anonymous, "order.start", {
    lines: [{ object: "shop.variant", id: variant.id, quantity: 2 }],
    email: `${unique("visitor")}@buyers.test`.toLowerCase(),
    delivery: {
      object: "shop.delivery",
      id: post,
      address: {
        name: "Vic Visitor",
        line1: "1 Shop Street",
        city: "Melbourne",
        region: "VIC",
        postcode: "3000",
        country: "AU",
      },
    },
  });
  const checkout = await op<{ url: string }>(anonymous, "order.checkout", {
    id: order.id,
    token: order.token,
    returnUrl: `${origin}/blocks`,
  });
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    const shopper = await visitor.newPage();
    await shopper.goto(checkout.url);
    await shopper.getByRole("button", { name: "Pay", exact: true }).click();
    await expect(shopper).toHaveURL(new RegExp(`^${origin}/blocks`), { timeout: 30_000 });
  } finally {
    await visitor.close();
    await anonymous.dispose();
  }
  // Paid: the host grants one shipment to pack.
  type Shipment = { id: string; values: Record<string, unknown> };
  const shipmentOf = async () =>
    (
      await op<{ items: Shipment[] }>(page.request, "record.list", {
        object: "shop.shipment",
        filter: { field: "order", op: "eq", value: order.id },
      })
    ).items[0];
  await expect
    .poll(async () => (await shipmentOf())?.values.state, { timeout: 30_000 })
    .toBe("to_pack");
  const shipment = (await shipmentOf()) as Shipment;

  // Orders to send: how many wait, then the order as one row with what to pack and how it goes.
  await open(page, "/s/shop/orders");
  await waitForScreen(page);
  const orders = page.getByRole("region", { name: "Orders to send" });
  await expect(orders.getByRole("heading", { name: /orders? to send/ })).toBeVisible();
  const row = orders.locator(`[data-order="${shipment.id}"]`);
  // A group of the queue, by its heading ("To pack · 1").
  const group = (name: string) =>
    orders
      .locator('[data-slot="queue"]')
      .filter({ has: page.getByRole("heading", { name: new RegExp(`^${name} · `) }) });
  await expect(row).toContainText(`2 × ${name}`);
  await expect(row).toContainText("Post");
  await expect(group("To pack").locator(`[data-order="${shipment.id}"]`)).toHaveCount(1);

  // Packed on its row, and taken back with Undo.
  await row.getByRole("button", { name: "Mark packed" }).click();
  await expect(group("Packed").locator(`[data-order="${shipment.id}"]`)).toHaveCount(1);
  await expect.poll(async () => (await shipmentOf())?.values.state).toBe("packed");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(group("To pack").locator(`[data-order="${shipment.id}"]`)).toHaveCount(1);
  await expect.poll(async () => (await shipmentOf())?.values.state).toBe("to_pack");

  // Packed again, then sent from the sheet that asks for the courier and tracking number only.
  await row.getByRole("button", { name: "Mark packed" }).click();
  await expect(row.getByRole("button", { name: "Mark sent", exact: true })).toBeVisible();
  await row.getByRole("button", { name: "More ways to mark sent" }).click();
  await page.getByRole("menuitem", { name: "With courier and tracking…" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Courier").fill("Australia Post");
  await sheet.getByLabel("Tracking number").fill("AP123456789");
  await sheet.getByRole("button", { name: "Mark sent", exact: true }).click();
  // Held five seconds with Undo, then made: the order leaves the queue.
  await expect(sheet).toHaveCount(0);
  await expect
    .poll(async () => (await shipmentOf())?.values, { timeout: 30_000 })
    .toMatchObject({
      state: "sent",
      courier: "Australia Post",
      tracking: "AP123456789",
    });
  await expect(row).toHaveCount(0, { timeout: 30_000 });
});
