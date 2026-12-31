// Doors that open by themselves (stage 190, ADRs 2500 to 2504), on the made-up lock company, one
// test per journey:
//   - an owner finds their doors, turns one on only once someone has checked that people can get
//     out, and makes doors the way in; the desk opens one;
//   - staff give someone a card, and stop it as lost.
// Nothing here opens a real door, and the number is nobody's.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

type Listed = { company: string | null; doors: { id: string; name: string; live: boolean }[] };

/** The made-up lock company, connected as an admin does it in Integrations. */
async function connected(request: APIRequestContext): Promise<Listed> {
  const now = await op<Listed>(request, "door.linked.list", {});
  if (now.company) return now;
  await op(request, "integration.setVendor", { vendor: "doors", enabled: true });
  const made = await op<{ connection: { id: string } }>(request, "connection.create", {
    vendor: "doors",
    scope: "org",
  });
  await op(request, "connection.bindResource", { id: made.connection.id, url: "doors://site" });
  return op<Listed>(request, "door.linked.list", {});
}

test.describe.configure({ mode: "serial" });

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await op(page.request, "door.settings.update", { way: "staff", byCard: false });
  await page.close();
});

test("an owner turns a door on once people can get out, and the desk opens it", {
  tag: "@phone",
}, async ({ page }) => {
  const { doors } = await connected(page.request);
  await op(page.request, "door.settings.update", { way: "staff", byCard: false });
  for (const door of doors.filter((d) => d.live)) {
    await op(page.request, "door.linked.update", { id: door.id, live: false });
  }
  await open(page, "/settings/getting-in");
  await page.getByRole("radio", { name: "Linked doors" }).click();
  await expect(page.getByText("No door is turned on yet.")).toBeVisible();
  await page.getByRole("link", { name: "Set up doors" }).click();
  await expect(page.getByRole("heading", { name: "Doors", exact: true })).toBeVisible();
  await expect(page.getByText("People must always be able to get out")).toBeVisible();
  await page.getByRole("button", { name: "Look for doors" }).click();
  await page.getByRole("link", { name: /Front door/ }).click();

  await page.getByRole("switch", { name: "This door opens by itself" }).click();
  const checked = page.getByRole("checkbox", { name: /people can always get out/ });
  // Tried again, the check is on record already.
  if (await checked.isVisible()) {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText("Check that people can always get out, then tick this."),
    ).toBeVisible();
    await checked.click();
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Front door is on")).toBeVisible();

  await page.getByRole("link", { name: "Doors", exact: true }).click();
  await expect(page.getByText("Front door won't open yet")).toBeVisible();
  await page.getByRole("link", { name: "Choose Linked doors in Getting in" }).click();
  await page.getByRole("radio", { name: "Linked doors" }).click();
  await expect(page.getByText("On: Front door.")).toBeVisible();
  await page.getByRole("switch", { name: "People open doors with a card or fob" }).click();
  await page.getByLabel(/^Each one after it/).fill("lots");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter an amount, such as 25.00.")).toBeVisible();
  await page.getByLabel(/^Each one after it/).fill("30");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await open(page, "/s/core/door");
  await page.getByRole("button", { name: "Open Front door" }).click();
  await expect(page.getByText("Front door is open")).toBeVisible();
});

test("staff give someone a card, and stop it when it is lost", { tag: "@phone" }, async ({
  page,
}) => {
  const { doors } = await connected(page.request);
  const front = doors.find((d) => d.name === "Front door");
  await op(page.request, "door.linked.update", { id: front?.id, live: true, exitChecked: true });
  await op(page.request, "door.settings.update", { way: "door", byCard: true });
  const name = `Priya ${unique("Nair")}`;
  const person = await op<{ id: string }>(page.request, "person.create", { displayName: name });
  const number = `77${Date.now()}`;
  await open(page, `/people/${person.id}?tab=bookings`);
  await page.getByRole("button", { name: "Give a card or fob" }).click();
  await page.getByRole("button", { name: "Give it" }).click();
  await expect(page.getByText("Type or scan the number")).toBeVisible();
  await page.getByLabel("Number on the card or fob").fill(number);
  await page.getByRole("button", { name: "Give it" }).click();
  const label = `Card ${number.slice(-4)}`;
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText(number)).toHaveCount(0);
  await page.getByRole("button", { name: `Stop ${label.toLowerCase()}` }).click();
  await page.getByRole("menuitem", { name: "It's lost" }).click();
  await expect(page.getByText(`${label} stopped`)).toBeVisible();
  await expect(page.getByText("Lost", { exact: true })).toBeVisible();
});
