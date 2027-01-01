// Telling members about a change (stage 188): staff write what changes and see what one person
// gets, send it, and see who was told. A price rise stays off until an admin turns it on, with the
// warning beside the switch. What is sent, to whom and when a price moves is the host's
// (packages/core/test/notices.test.ts).
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  runMinuteCron,
  sentMail,
} from "./integration-helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.ok(), `${name}: ${await response.text()}`).toBe(true);
  return ((await response.json()) as { data: T }).data;
}

test("staff tell somebody about new hours and see that they were told", async ({ page }) => {
  test.slow();
  const outbox = fakeAddress("tell");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  const before = await op<{ email: unknown }>(page.request, "notification.deliverySettings", {});
  await op(page.request, "notification.updateDeliverySettings", {
    email: await connectionId(connection),
  });
  try {
    const last = unique("Nair");
    const to = `priya-${last.toLowerCase()}@example.com`;
    await op(page.request, "person.create", {
      givenName: "Priya",
      familyName: last,
      emails: [{ email: to }],
    });
    await open(page, "/tell/new");
    await page.getByRole("radio", { name: "Opening hours" }).click();
    await page.getByRole("combobox", { name: "Who hears" }).filter({ visible: true }).click();
    await page.getByRole("option", { name: "people you pick" }).click();
    // Send works from the start, and goes to what is missing.
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByPlaceholder("Find someone")).toBeFocused();
    await page.getByPlaceholder("Find someone").fill(last);
    await page.getByRole("option", { name: new RegExp(last) }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("We open at 5 am from Monday.");
    await expect(page.locator('[data-cos="part:notice.preview"]')).toContainText(
      "We open at 5 am from Monday.",
    );
    await page.getByRole("button", { name: "Send to 1 person" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "New opening hours" })).toBeVisible();
    await expect(page.locator('[data-cos="row:notice.person"]')).toContainText(last);
    await expect
      .poll(
        async () => {
          await runMinuteCron(page.request);
          return (await sentMail(page.request, outbox)).some((m) => m.to.includes(to));
        },
        { timeout: 60_000 },
      )
      .toBe(true);
  } finally {
    await op(page.request, "notification.updateDeliverySettings", {
      email: before.email as string | null,
    });
  }
});

test("a new price for people who have joined starts switched off, beside its warning", async ({
  page,
}) => {
  await open(page, "/settings/notices");
  await expect(page.getByText("Ask a lawyer before you turn this on")).toBeVisible();
  await expect(
    page.getByRole("switch", { name: "Let staff raise the price of people who've already joined" }),
  ).not.toBeChecked();
});
