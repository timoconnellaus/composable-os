// Waivers, photo consent and emergencies (stage 178), one test per journey:
//   - an admin says in Settings how long a waiver lasts and that people are asked about photos;
//     staff write down a no and whom to call on the Person page, and then an accident;
//   - a guest with no account signs from the emailed link before they arrive, and the Person page
//     shows it.
// The email's own words are the host's tests' work: here a link's row is given a known token, as
// customer-documents.spec.ts does. All text is fixture text.
import { createHash, randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { choose, fillName, open, unique } from "./helpers.ts";
import { localSql } from "./local-database.ts";

async function op<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const POINT = "waiverfixture";
const FIXTURE = `import { defineExtension } from "@composable-os/sdk";
export default defineExtension({
  id: "waiverfixture",
  version: "0.0.1",
  contractVersion: 1,
  label: "Waiver point (fixture)",
  permissions: { modules: [] },
  objects: {
    visit: {
      label: "Fixture visit", plural: "Fixture visits", titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        person: { type: "relation", label: "Person", to: "person" },
        state: { type: "select", label: "State", options: [
          { value: "open", label: "Open" }, { value: "done", label: "Done" },
        ] },
      },
      states: { field: "state", initial: "open", moves: [{ from: "open", to: "done", by: ["staff"] }] },
      agreements: { point: "${POINT}", label: "Starting a fixture visit", enter: ["open"], person: "person" },
    },
  },
});
`;

/** A published waiver, asked of whoever takes the fixture's visit. */
async function waiver(page: Page): Promise<string> {
  await op(page, "extension.install", { id: POINT, files: { "index.ts": FIXTURE } });
  const title = unique("Fixture waiver ");
  const { id } = await op<{ id: string }>(page, "agreement.create", { title, kind: "waiver" });
  const saved = await op<{ hash: string; rev: number }>(page, "agreement.draft.save", {
    id,
    body: {
      blocks: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Fixture text: not a real document." }],
        },
      ],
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
  await op(page, "agreement.attach", { documentId: id, points: [POINT] });
  return title;
}

async function person(page: Page, givenName: string): Promise<string> {
  const { id } = await op<{ id: string }>(page, "person.create", {
    givenName,
    familyName: unique("Waiver"),
    emails: [{ email: `${unique(givenName.toLowerCase())}@example.com` }],
  });
  return id;
}

test("an admin sets how long a waiver lasts and asks about photos; staff write down a no and an accident", async ({
  page,
}) => {
  const title = await waiver(page);
  const id = await person(page, "Priya");

  await open(page, "/settings/waivers");
  const lasts = page.getByRole("combobox", { name: `How long a signature on ${title} lasts` });
  await lasts.click();
  await page.getByRole("option", { name: "12 months", exact: true }).click();
  await expect(lasts).toContainText("12 months");
  const photos = page.getByRole("switch", { name: /use photos of them/ });
  if ((await photos.getAttribute("aria-checked")) !== "true") await photos.click();
  await expect(photos).toBeChecked();
  const asked = page.getByRole("combobox", { name: "Whether people say who to call" });
  await expect(asked).toBeEnabled();
  await asked.click();
  await page.getByRole("option", { name: "are asked", exact: true }).click();
  await expect(asked).toContainText("are asked");

  await open(page, `/people/${id}?tab=agreements`);
  const care = page.getByRole("region", { name: "Photos and emergencies" });
  await care.getByRole("button", { name: "Show" }).click();
  await care.getByRole("button", { name: "Write down what they said" }).click();
  const dialog = page.getByRole("dialog");
  await choose(dialog.getByLabel("Photos in the app"), "No", { exact: true });
  await dialog.getByLabel("First name").fill("Dev");
  await dialog.getByLabel("Last name").fill("Nair");
  await dialog.getByLabel("Who they are to them").fill("Brother");
  await dialog.getByLabel("Phone").fill("0400 000 000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(care.getByText("Dev Nair · Brother")).toBeVisible();
  await expect(care.getByRole("link", { name: "0400 000 000" })).toHaveAttribute(
    "href",
    "tel:0400000000",
  );
  await care.getByText("Every answer").click();
  await expect(care.getByText(/^No to photos in the app/)).toBeVisible();

  await care.getByRole("link", { name: "Write down an accident" }).click();
  await expect(page.getByRole("heading", { name: "Write down an accident" })).toBeVisible();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved on Priya" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Put Priya .* on hold$/ })).toBeVisible();
});

test("a guest signs from their link before they arrive, and the desk sees it", {
  tag: "@phone",
}, async ({ page, browser }) => {
  const title = await waiver(page);
  const id = await person(page, "Noor");
  await open(page, `/people/${id}?tab=agreements`);
  await page.getByRole("button", { name: "Email a guest a link to sign" }).click();
  await expect(page.getByText(/^Link sent .* They have not signed yet/)).toBeVisible();

  const token = randomBytes(32).toString("hex");
  const link = `agl_${randomBytes(13).toString("hex").toUpperCase()}`;
  localSql(
    `UPDATE core_agreement_link SET id = '${link}', token_hash = '${createHash("sha256").update(token).digest("hex")}' WHERE person_id = '${id}' AND state = 'waiting';`,
  );
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();
  await guest.goto(`/waiver/${link}?token=${"0".repeat(64)}`);
  await expect(guest.getByText(title)).toHaveCount(0);
  await guest.goto(`/waiver/${link}?token=${token}`);
  await expect(guest.getByText(/^Hi Noor\. There /)).toBeVisible({ timeout: 30_000 });
  // Other specs' documents may be due as well: each is read and agreed to in turn.
  await expect(async () => {
    const tick = guest.getByRole("checkbox");
    if (await tick.count()) {
      await tick.first().check();
      await fillName(guest.locator("form"), "Noor Fixture");
      await guest.getByRole("button", { name: /^(Sign|Agree and continue)$/ }).click();
    }
    await expect(guest.getByRole("heading", { name: "You're signed" })).toBeVisible({
      timeout: 500,
    });
  }).toPass({ timeout: 60_000, intervals: [100] });
  await context.close();

  await page.reload();
  await expect(page.getByText("Signed from a link emailed to them").first()).toBeVisible();
});
