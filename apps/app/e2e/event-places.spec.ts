// Stage 183 end to end, one journey: a member books a free event for themselves and a guest by
// name, on the site; the guest signs on the page their own link opens, with no sign-in; staff tick
// people in on the event's page and see who is still to sign; the member gives the guest's place
// up. Prices, limits, the steps of what comes back and calling off are the host's tests
// (packages/core/test/events-for-members.test.ts).
import { expect, type Page, test } from "@playwright/test";
import { fillName, open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  sentMail,
} from "./integration-helpers.ts";

async function op<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** A waiver everybody coming to an event signs. */
async function eventWaiver(page: Page): Promise<string> {
  const { id } = await op<{ id: string }>(page, "agreement.create", {
    title: unique("Event waiver "),
    kind: "waiver",
  });
  const saved = await op<{ hash: string; rev: number }>(page, "agreement.draft.save", {
    id,
    body: {
      blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture text: not real." }] }],
    },
    tickLabel: "I have read the fixture",
  });
  await op(page, "agreement.publish", {
    documentId: id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await op(page, "agreement.attach", { documentId: id, points: ["event"] });
  return id;
}

test("a member books an event for themselves and a guest, who signs by their own link", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const origin = new URL(baseURL ?? "").origin;
  await op(page, "extension.install", { id: "ticketing", shipped: true });
  await op(page, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  const before = await op<{ signup: string; emailConnectionId: string | null }>(
    page,
    "customer.settings.get",
    {},
  );
  const outbox = fakeAddress("eventplaces");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  await op(page, "customer.settings.update", {
    signup: "open",
    emailConnectionId: await connectionId(connection),
  });
  await open(page, "/settings/users");
  const signInMail = page.getByTestId("sign-in-mail");
  if ((await signInMail.getAttribute("data-ready")) !== "true") {
    await signInMail.getByRole("switch").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Send without review" })
      .click();
  }
  await expect(signInMail).toHaveAttribute("data-ready", "true");
  const waiver = await eventWaiver(page);
  try {
    const name = unique("Sunset barbecue ");
    const event = await op<{ id: string }>(page, "record.create", {
      object: "ticketing.event",
      values: {
        name,
        places: 20,
        timezone: "Australia/Sydney",
        startsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
    });
    await op(page, "record.create", {
      object: "ticketing.tickettype",
      values: { event: event.id, name: "Entry", price: 0 },
    });
    await op(page, "record.update", {
      object: "ticketing.event",
      id: event.id,
      values: { status: "on_sale" },
    });
    const email = `${unique("member")}@members.test`.toLowerCase();
    const family = unique("Member");
    await op(page, "person.create", {
      givenName: "Robin",
      familyName: family,
      emails: [{ email }],
    });

    // The member, signed in by code.
    const member = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const asked = await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
      data: { email, type: "sign-in" },
      headers: { origin },
    });
    expect(asked.status(), await asked.text()).toBe(200);
    let code = "";
    await expect
      .poll(
        async () => {
          const mail = (await sentMail(page.request, outbox)).filter((m) => m.to.includes(email));
          code = /\b(\d{6})\b/.exec(mail.at(-1)?.text ?? "")?.[1] ?? "";
          return code;
        },
        { timeout: 30_000 },
      )
      .toMatch(/^\d{6}$/);
    const signedIn = await member.request.post("/api/customer-auth/sign-in/email-otp", {
      data: { email, otp: code },
      headers: { origin },
    });
    expect(signedIn.status(), await signedIn.text()).toBe(200);
    const onSale = await member.request.post("/api/v1/op/x.ticketing.eventsOnSale", {
      data: { event: event.id },
    });
    const [listed] = ((await onSale.json()) as { data: { events: unknown[] } }).data.events;
    const site = await member.newPage();
    const url = `/blocks?block=ticketing-book-event&component=BookEvent&props=${encodeURIComponent(
      JSON.stringify({ event: listed, signedIn: true, returnUrl: `${origin}/blocks` }),
    )}`;
    await site.goto(url);
    await site.getByRole("button", { name: "Add a guest" }).click();
    await site.getByLabel("Guest 1's first name").fill("Sam");
    await site.getByLabel("Guest 1's last name").fill("Example");
    await site.getByRole("button", { name: "Book 2" }).click();
    // The member signs their own, in place; the guest's is the guest's.
    const form = site.getByRole("form", { name: /Event waiver/ });
    await form.getByRole("checkbox").check();
    await fillName(form, `Robin ${family}`);
    await form.getByRole("button", { name: /^Agree/ }).click();
    await expect(site).toHaveURL(`${origin}/blocks`);

    // Booked: the guest still has to sign, and the link is the member's to send.
    await site.goto(url);
    await expect(site.getByText("They still need their link to sign")).toBeVisible();
    const people = await member.request.post("/api/v1/op/order.people", {
      data: { of: { object: "ticketing.event", id: event.id } },
    });
    const guest = (
      (await people.json()) as { data: { people: { id: string; kind: string }[] } }
    ).data.people.find((one) => one.kind === "guest");
    const made = await member.request.post("/api/v1/op/order.guestLink", {
      data: { id: guest?.id },
      headers: { "idempotency-key": crypto.randomUUID() },
    });
    expect(made.status(), await made.text()).toBe(200);
    const link = ((await made.json()) as { data: { url: string } }).data.url;
    expect(new URL(link).origin).toBe(origin);

    // Staff: two going, one still to sign.
    await open(page, `/x/ticketing.event/${event.id}`);
    await page.getByRole("tab", { name: "Going" }).click();
    const going = page.getByRole("region", { name: "Who's coming" });
    await expect(going.getByRole("heading", { name: "0 of 2 here" })).toBeVisible();
    await expect(going.getByRole("listitem").filter({ hasText: "Sam Example" })).toContainText(
      "Still to sign",
    );

    // The guest, with no session.
    const visitor = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const theirs = await visitor.newPage();
    await theirs.goto(link);
    await expect(theirs.getByRole("heading", { name })).toBeVisible();
    await expect(theirs.getByText(/^Robin booked this for you\./)).toBeVisible();
    await theirs.getByRole("checkbox", { name: "I'm Sam Example, and I'm 18 or over" }).check();
    await theirs.getByRole("button", { name: "Read and sign" }).click();
    const own = theirs.getByRole("form", { name: /Event waiver/ });
    await own.getByRole("checkbox").check();
    await fillName(own, "Sam Example");
    await own.getByRole("button", { name: "Agree" }).click();
    await expect(theirs.getByText(/You've signed/)).toBeVisible();

    // Staff tick the guest in.
    await page.reload();
    const sam = going.getByRole("listitem").filter({ hasText: "Sam Example" });
    await expect(sam).not.toContainText("Still to sign");
    await sam.getByRole("checkbox").click();
    await expect(going.getByRole("heading", { name: "1 of 2 here" })).toBeVisible();
    await sam.getByRole("checkbox").click();
    await expect(going.getByRole("heading", { name: "0 of 2 here" })).toBeVisible();

    // The member gives the guest's place up: only theirs stays, and the link opens nothing.
    await site.getByRole("button", { name: "Can't make it" }).click();
    const leaving = site.getByRole("dialog");
    await leaving.getByRole("checkbox", { name: /Me|Robin/ }).uncheck();
    await leaving.getByRole("button", { name: "Pull out" }).click();
    await expect(site.getByText("They still need their link to sign")).toHaveCount(0);
    await page.reload();
    await expect(going.getByRole("heading", { name: "0 of 1 here" })).toBeVisible();
    await theirs.reload();
    await expect(theirs.getByRole("heading", { name })).toHaveCount(0);
    await visitor.close();
    await member.close();
  } finally {
    await op(page, "agreement.retire", { documentId: waiver });
    await op(page, "customer.settings.update", {
      signup: before.signup,
      ...(before.emailConnectionId ? { emailConnectionId: before.emailConnectionId } : {}),
    });
  }
});
