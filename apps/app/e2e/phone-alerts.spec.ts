// Alerts on the phone (stage 148), what only a browser can prove: an admin ticks the ways a message
// goes in Settings → Messages and they are kept, and a member of staff picks a notice for their own
// phone in Settings → Notifications. What is then sent, held in quiet hours and never sent twice is
// covered by apps/runner/test/routine-pushes.test.ts.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, installShipped, open } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** Alerts set up for the business, once: the push connection, on the fake sender. */
async function setUpAlerts(request: APIRequestContext) {
  await op(request, "integration.setVendor", { vendor: "push", enabled: true });
  const held = await op<{ items: { vendor: string; status: string }[] }>(
    request,
    "connection.list",
    {},
  );
  if (held.items.some((c) => c.vendor === "push" && c.status === "active")) return;
  const made = await op<{ connection: { id: string } }>(request, "connection.create", {
    vendor: "push",
    scope: "org",
  });
  await op(request, "connection.bindResource", { id: made.connection.id, url: "push://app" });
}

/** Presses a box until it is as wanted, and finds it so after a reload. */
async function set(page: Page, path: string, name: string, on: boolean) {
  const box = page.getByRole("checkbox", { name, exact: true });
  await expect(box).toBeEnabled();
  if ((await box.getAttribute("aria-checked")) !== String(on)) await box.click();
  await expect(box).toHaveAttribute("aria-checked", String(on));
  await expect(box).toBeEnabled();
  await open(page, path);
  await expect(box).toHaveAttribute("aria-checked", String(on));
}

test("an admin picks how each message goes, and what reaches their own phone", {
  tag: "@phone",
}, async ({ page }) => {
  test.setTimeout(120_000);
  await installShipped(page.request, "bookings");
  await setUpAlerts(page.request);

  const messages = "/settings/routine-email";
  await open(page, messages);
  await expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible();
  const reminder = page.getByTestId("routine-kind-bookings.reminder").getByRole("rowheader");
  const label = ((await reminder.locator("span").first().textContent()) ?? "").trim();
  await set(page, messages, `${label} by app`, true);
  await set(page, messages, `${label} by app`, false);
  // Its email stays on by itself.
  await expect(page.getByRole("checkbox", { name: `${label} by email` })).toBeChecked();
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Quiet hours saved")).toBeVisible();
  await expectNoHorizontalScroll(page);

  const mine = "/settings/notifications";
  await open(page, mine);
  await set(page, mine, "Approvals waiting by Phone", true);
  await set(page, mine, "Approvals waiting by Phone", false);
  await expectNoHorizontalScroll(page);
});
