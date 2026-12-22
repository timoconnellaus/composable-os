// The Inbox's texts (stage 98, ADR 1320), one journey: a staff member texts a person and reads
// their reply. An admin sets texts up (the text connection on the fake provider, a price, a
// limit); the first text to a person is written with a detail and an emoji and sent; the person's
// reply arrives through the provider's signed webhook and shows in the chat and in the list of
// people, under "Needs a reply"; a saved message is made, reworded, and put into the box from the
// bookmark menu; the person replies STOP and the box closes. On a phone the list and the chat take
// turns, so the same journey runs at both sizes.
//
// Nothing leaves this machine: the fake provider keeps what it "sent" in memory. Rules and edge
// cases (order, duplicate deliveries, limits, quiet hours, roles, two organisations) are in core's
// vitest (text-history, text-send, text-saved).

import { createHmac } from "node:crypto";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { isPhone, open, unique } from "./helpers.ts";
import { runMinuteCron } from "./integration-helpers.ts";
import { byName } from "./names.ts";

// The fake text provider's signing secret on localhost (gatekeeper-text, provider.ts). Not a secret.
const FAKE_SECRET = "fake-text-dev-secret";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** Texts set up for the business, once: the text connection with its sender, a price, a limit. */
async function setUpTexts(request: APIRequestContext) {
  await op(request, "integration.setVendor", { vendor: "text", enabled: true });
  const held = await op<{ items: { id: string; vendor: string; status: string }[] }>(
    request,
    "connection.list",
    {},
  );
  if (!held.items.some((c) => c.vendor === "text" && c.status === "active")) {
    const made = await op<{ connection: { id: string } }>(request, "connection.create", {
      vendor: "text",
      scope: "org",
    });
    await op(request, "connection.bindResource", { id: made.connection.id, url: "text://sender" });
  }
  await op(request, "routineMail.settings.update", {
    senderName: "Example Gym",
    quietZone: "UTC",
    // The same start and end: no quiet hours, so the journey sends whatever time it runs.
    quietHours: { start: "00:00", end: "00:00" },
    textSegmentPriceMinor: 8,
    textLimitMinor: 1_000_000,
    textCountries: ["AU"],
  });
}

/** A reply from `from`, as the provider delivers it, then the minute that hands it to the host. */
async function reply(request: APIRequestContext, from: string, text: string) {
  const body = JSON.stringify({ id: unique("evt"), events: [{ type: "reply", from, text }] });
  const t = String(Math.floor(Date.now() / 1000));
  const mac = createHmac("sha256", FAKE_SECRET).update(`${t}.${body}`).digest("hex");
  const response = await request.post("/gatekeeper/text/in/fake", {
    headers: { "content-type": "application/json", "x-fake-signature": `t=${t},v1=${mac}` },
    data: body,
  });
  expect(response.status(), await response.text()).toBe(200);
  await runMinuteCron(request);
}

test("a staff member texts a person, reads their reply, and uses a saved message", {
  tag: "@phone",
}, async ({ page }) => {
  test.setTimeout(150_000);
  const token = unique();
  const given = `Aroha${token}`;
  // A mobile from the range kept for fiction, different each run.
  const mobile = `+614915${String(Date.now()).slice(-5)}`;
  const savedName = isPhone(page) ? "Running late (e2e phone)" : "Running late (e2e)";

  await setUpTexts(page.request);
  const person = await op<{ id: string }>(page.request, "person.create", { givenName: given });
  await op(page.request, "person.update", {
    id: person.id,
    phones: [{ number: mobile, primary: true }],
  });

  // A first text: nothing in the chat yet, and the box under it.
  await open(page, `/inbox/texts?person=${person.id}`);
  const chat = byName(page, "block:texts.person");
  const log = chat.getByRole("log", { name: `Texts with ${given}` });
  await expect(log).toBeVisible();
  await expect(chat.getByRole("link", { name: `Call ${given}` })).toHaveAttribute(
    "href",
    `tel:${mobile}`,
  );
  const box = chat.getByRole("textbox", { name: `Text to ${given}` });
  const send = chat.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeDisabled();

  // Written with a detail and an emoji; the count shows before it is sent.
  await box.fill("Hi ");
  await chat.getByRole("button", { name: "Add a detail" }).click();
  await page.getByRole("button", { name: /^First name/ }).click();
  await expect(box).toHaveValue("Hi {first name}");
  await chat.getByRole("button", { name: "Emoji" }).click();
  await page.getByRole("button", { name: "👋", exact: true }).click();
  await expect(box).toHaveValue("Hi {first name}👋");
  await expect(chat.locator("[data-slot=message-count]")).toContainText("/ 70");
  await send.click();

  // It is in the chat as the person gets it, and the box is empty again.
  await expect(log.getByText(`Hi ${given}👋`)).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(log.getByText("Sent", { exact: true })).toBeVisible();

  // Their reply arrives and shows without the page being opened again.
  await reply(page.request, mobile, `Thanks ${token}, see you then`);
  await expect(log.getByText(`Thanks ${token}, see you then`)).toBeVisible({ timeout: 30_000 });

  // The list of people has them, under "Needs a reply" too. On a phone the list is behind Back.
  if (isPhone(page)) {
    await chat.getByRole("button", { name: "Back" }).click();
    await expect(chat).toHaveCount(0);
  }
  const inbox = byName(page, "list:texts.people");
  await inbox.getByRole("radio", { name: "Needs a reply" }).click();
  const row = byName(inbox, "row:texts.person").filter({ hasText: given });
  await expect(row).toContainText(`Thanks ${token}, see you then`);

  // A saved message, made when it is not there yet, then reworded.
  await page.getByRole("link", { name: "Saved messages" }).click();
  const saved = byName(page, "block:texts.saved");
  await expect(saved).toBeVisible();
  const item = saved.getByRole("button").filter({ hasText: savedName });
  if ((await item.count()) === 0) {
    await saved.getByRole("button", { name: "New saved message" }).click();
    await saved.getByLabel("Name").fill(savedName);
    await saved.getByRole("textbox", { name: "Message" }).fill("Running late, {first name}.");
    await expect(saved.getByRole("log", { name: "As Aroha gets it" })).toContainText(
      "Running late, Aroha.",
    );
    await saved.getByRole("button", { name: "Save", exact: true }).click();
    await expect(item).toHaveCount(1);
  }
  await item.click();
  const words = `Running late, {first name}. About ${token.slice(-4)} minutes.`;
  await saved.getByRole("textbox", { name: "Message" }).fill(words);
  await saved.getByRole("button", { name: "Save", exact: true }).click();
  await expect(item).toContainText(`About ${token.slice(-4)} minutes.`);

  // Back in the chat, the bookmark menu puts it in the box, and it is sent with their name.
  await open(page, `/inbox/texts?person=${person.id}`);
  await expect(log.getByText(`Thanks ${token}, see you then`)).toBeVisible();
  await chat.getByRole("button", { name: "Saved messages" }).click();
  await page.getByRole("button").filter({ hasText: savedName }).click();
  await expect(box).toHaveValue(words);
  await send.click();
  // Handed to the provider before the next reply: a STOP that beats it would keep it back.
  await expect(
    log
      .locator("[data-slot=message-bubble]")
      .filter({ hasText: `Running late, ${given}. About ${token.slice(-4)} minutes.` }),
  ).toContainText("Sent");

  // They reply STOP: the box closes, and the chat stays.
  await reply(page.request, mobile, "STOP");
  await expect(chat.locator("[data-slot=message-writer][data-blocked=true]")).toBeVisible({
    timeout: 30_000,
  });
  await expect(log.getByText(`Hi ${given}👋`)).toBeVisible();
});
