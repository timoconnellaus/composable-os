// Search from the header (the second screen review, 2026-12-02): typing a name puts the person
// named so first, with what they hold; typing a name nobody has says "Nobody called …" and offers
// to add them, with the name filled in. The ranking itself is the host's, tested in packages/core
// (search-ranking.test.ts).
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, pressUntil, unique } from "./helpers.ts";

async function op<T>(
  request: APIRequestContext,
  name: string,
  input: unknown,
  ok = true,
): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return (ok ? body.data : body.error) as T;
}

test("staff find a person by name with what they hold, or add someone nobody has", async ({
  page,
}) => {
  // A name nobody else in the local database has, standing for "Jess".
  const name = unique("Jess").toLowerCase();
  const given = name.charAt(0).toUpperCase() + name.slice(1);
  await op(page.request, "extension.install", { id: "memberships", shipped: true }, false);
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: given,
    familyName: "Smith",
  });
  // Someone whose name only starts with it, who must come second.
  await op(page.request, "person.create", { givenName: `${given}ica`, familyName: "Brown" });
  const passType = await op<{ id: string }>(page.request, "record.create", {
    object: "memberships.passtype",
    values: { title: "Ten classes", price: 200, uses: 10, validDays: 90 },
  });
  await op(page.request, "x.memberships.givePass", {
    personId: person.id,
    passTypeId: passType.id,
    reason: "A test of search",
  });

  await open(page, "/");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await page.getByTestId("open-palette").click();
  await expect(palette).toBeVisible();
  await page.keyboard.type(name);
  const options = palette.getByRole("option");
  await expect(options.first()).toContainText(`${given} Smith`);
  await expect(options.first().getByTestId("search-holds")).toContainText("Ten classes");
  await expect(options.nth(1)).toContainText(`${given}ica Brown`);
  await expect(palette.getByTestId("search-nobody")).toHaveCount(0);
  await options.first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${given} Smith`);

  // Nobody has the name: say so, with what was typed, and offer to add them.
  const nobody = `${unique("Quillon").toLowerCase()} Hart`;
  await pressUntil(page, "ControlOrMeta+k", palette);
  await page.keyboard.type(nobody);
  const none = palette.getByTestId("search-nobody");
  await expect(none).toBeVisible();
  await expect(none).toContainText(`Nobody called ${nobody}`);
  await expect(palette.getByTestId("search-related")).toHaveCount(0);
  await none.getByRole("option", { name: `Add ${nobody} as a new person` }).click();
  const dialog = page.getByRole("dialog", { name: "New person" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Given name")).toHaveValue(nobody.split(" ")[0] ?? "");
  await expect(dialog.getByLabel("Family name")).toHaveValue("Hart");
});
