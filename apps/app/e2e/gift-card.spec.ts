// Stage 155 end to end: an admin starts selling gift cards, a guest buys one for a friend and pays
// on the provider's (fake) page, the friend gets the email, and spends the code on an order of
// their own: the total drops before they pay, and the rest goes on the card. Staff then see what
// is left on the card, give the buyer credit, and use it at the desk. What cannot be used twice,
// two spends at once, refunds and expiry are the host's tests (packages/core/test/credit.test.ts,
// gift-cards.test.ts).
import { expect, type Page, request as playwrightRequest, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  fakeAddress,
  openIntegrations,
  runMinuteCron,
  sentMail,
} from "./integration-helpers.ts";
import { byName } from "./names.ts";

/** A staff call through the HTTP surface, with the suite's signed-in session. */
async function staffOp<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** The provider's page, then back on the order's page, paid. */
async function payOnFakePage(guest: Page, orderUrl: string) {
  await expect(guest).toHaveURL(/\/gatekeeper\/payments\/fake\/pay\/fcs_/);
  await guest.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(guest).toHaveURL(orderUrl);
  await expect(guest.getByTestId("guest-order-state")).toHaveAttribute("data-state", "paid", {
    timeout: 30_000,
  });
}

test("a gift card is bought, emailed and spent, and staff give and use credit", async ({
  page,
  baseURL,
  browser,
}) => {
  test.setTimeout(180_000);
  const origin = new URL(baseURL ?? "").origin;
  await staffOp(page, "extension.install", { id: "ticketing", shipped: true });
  await staffOp(page, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await staffOp(page, "integration.setVendor", { vendor: "payments", enabled: true });
  const connections = await staffOp<{ items: { id: string; vendor: string; status: string }[] }>(
    page,
    "connection.list",
    {},
  );
  const payments =
    connections.items.find((c) => c.vendor === "payments" && c.status === "active")?.id ??
    (
      await staffOp<{ connection: { id: string } }>(page, "connection.create", {
        vendor: "payments",
        scope: "org",
      })
    ).connection.id;
  await staffOp(page, "connection.bindResource", { id: payments, url: "payments://merchant/fake" });
  const outbox = fakeAddress("gifts");
  await openIntegrations(page);
  const mail = await connectFake(page, outbox, "org");
  await addFakeResource(page, mail, "Outbox", outbox);
  await staffOp(page, "notification.updateDeliverySettings", {
    email: await mail.getAttribute("data-connection"),
  });
  await staffOp(page, "outbound.setAutoApprove", { tag: "fake.signin", enabled: true });

  // The admin starts selling them.
  await open(page, "/settings/orders");
  const sells = page.getByRole("switch", { name: "Sell gift cards" }).filter({ visible: true });
  if ((await sells.getAttribute("aria-checked")) !== "true") await sells.click();
  await expect(page.getByLabel(/Gift card amounts/)).toHaveValue("25, 50, 100");

  // A guest buys one for a friend, to go today.
  const anonymous = await playwrightRequest.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const guestOp = async <T>(name: string, input: unknown): Promise<T> => {
    const response = await anonymous.post(`/api/v1/op/${name}`, {
      data: input,
      headers: { "idempotency-key": crypto.randomUUID() },
    });
    const body = (await response.json()) as { data?: T };
    expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
    return body.data as T;
  };
  const buyer = `${unique("buyer")}@buyers.test`.toLowerCase();
  const friend = `${unique("friend")}@buyers.test`.toLowerCase();
  const bought = await guestOp<{ orderId: string; token: string }>("giftCard.buy", {
    amount: 5_000,
    toName: "Leo",
    toEmail: friend,
    fromName: "Priya",
    email: buyer,
  });
  const guestContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await guestContext.newPage();
  const giftUrl = `${origin}/order/${bought.orderId}?token=${bought.token}`;
  await guest.goto(giftUrl);
  await expect(guest.getByTestId("guest-pay")).toBeEnabled({ timeout: 30_000 });
  // A gift card is never paid for with a gift card.
  await expect(guest.getByRole("button", { name: "+ Use a gift card" })).toHaveCount(0);
  await guest.getByTestId("guest-pay").click();
  await payOnFakePage(guest, giftUrl);

  // Its email, with the code; the subject, which a lock screen shows, has no amount.
  let code = "";
  await expect
    .poll(
      async () => {
        await runMinuteCron(page.request);
        const sent = (await sentMail(page.request, outbox)).find((m) => m.to.includes(friend));
        expect(sent?.subject ?? "").not.toContain("$");
        code = /[0-9A-Z]{4}(?:-[0-9A-Z]{4}){3}/.exec(sent?.text ?? "")?.[0] ?? "";
        return code;
      },
      { timeout: 30_000 },
    )
    .not.toBe("");

  // The friend's own order, for more than the card holds.
  const event = await staffOp<{ id: string }>(page, "record.create", {
    object: "ticketing.event",
    values: { name: unique("Open night "), places: 20 },
  });
  await staffOp(page, "record.update", {
    object: "ticketing.event",
    id: event.id,
    values: { status: "on_sale" },
  });
  const ticketType = await staffOp<{ id: string }>(page, "record.create", {
    object: "ticketing.tickettype",
    values: { event: event.id, name: "Entry", price: 70 },
  });
  const order = await guestOp<{ id: string; token: string }>("x.ticketing.orderStart", {
    lines: [{ ticketTypeId: ticketType.id, quantity: 1 }],
    email: friend,
  });
  const orderUrl = `${origin}/order/${order.id}?token=${order.token}`;
  await guest.goto(orderUrl);
  await guest.getByRole("button", { name: "+ Use a gift card" }).click();
  await guest.getByLabel("Gift card code").fill("AAAA-BBBB-CCCC-DDDD");
  await guest.getByRole("button", { name: "Use it" }).click();
  await expect(guest.getByRole("alert")).toBeVisible();
  await guest.getByLabel("Gift card code").fill(code.toLowerCase());
  await guest.getByRole("button", { name: "Use it" }).click();
  await expect(byName(guest, "part:order.giftCard")).toContainText("$50.00");
  await expect(guest.getByTestId("guest-pay")).toHaveText("Pay $20.00");
  await guest.getByTestId("guest-pay").click();
  await payOnFakePage(guest, orderUrl);
  // The buyer's next order, which staff take the money for below.
  const desk = await guestOp<{ id: string }>("x.ticketing.orderStart", {
    lines: [{ ticketTypeId: ticketType.id, quantity: 1 }],
    email: buyer,
  });
  await guestContext.close();
  await anonymous.dispose();

  // Staff: nothing is left on it, and the order says what paid it.
  await open(page, "/orders/credit");
  await expect(byName(page, "row:giftCard").filter({ hasText: friend })).toContainText("$0.00");
  await open(page, `/orders/${order.id}`);
  await expect(page.getByTestId("order-payments")).toContainText("Credit or gift card");

  // Credit for the buyer, from their page, and spent at the desk.
  const { personId } = await staffOp<{ personId: string }>(page, "order.get", {
    id: bought.orderId,
  });
  await open(page, `/people/${personId}`);
  await page.getByRole("tab", { name: "Payments" }).click();
  await page.getByRole("button", { name: "Give credit" }).click();
  const dialog = byName(page, "dialog:credit.give");
  await dialog.getByLabel(/^Amount/).fill("20");
  await dialog.getByLabel(/^Why/).fill("The class was cancelled on the day");
  await dialog.getByRole("button", { name: "Give credit" }).click();
  await expect(byName(page, "part:person.credit.balance")).toHaveText("$20.00");
  const { personId: whose } = await staffOp<{ personId: string | null }>(page, "order.get", {
    id: desk.id,
  });
  if (!whose) await staffOp(page, "order.setPerson", { id: desk.id, personId });
  await open(page, `/orders/${desk.id}`);
  await page.getByRole("button", { name: /^Use their .+ credit \(\$20\.00\)$/ }).click();
  await expect(page.getByTestId("order-payments")).toContainText("$20.00");
  // Other specs expect no email to go out.
  await staffOp(page, "notification.updateDeliverySettings", { email: null });
});
