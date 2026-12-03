// Stage 89 step 5 (ADR 1141): parties, people on a record in a role its object declares. Staff
// put a person on a deal as its champion from the deal's People tab, see them there with their
// note, and see the deal on the person's page under "On these records"; taking them off empties
// both.
import { expect, test } from "@playwright/test";
import { createPerson, open, unique } from "./helpers.ts";

test("put a person on a deal, see the deal on their page, and take them off", async ({ page }) => {
  const token = unique("pty");
  const personId = await createPerson(page, { given: "Ada", family: `Byron${token}` });
  const name = `Ada Byron${token}`;

  await open(page, "/x/deals.deal");
  await page.getByRole("button", { name: "New deal" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Name( \*)?$/).fill(`Engine ${token}`);
  await dialog.getByRole("button", { name: "Create deal" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Engine ${token}`);
  const dealUrl = page.url().split("?")[0] ?? "";

  await page.getByRole("tab", { name: "People" }).click();
  const people = page.getByTestId("record-parties");
  await expect(people).toContainText("No one yet");
  await people.getByRole("button", { name: "Add someone" }).click();
  const form = page.getByTestId("party-add");
  await form.getByRole("button", { name: /^Person:/ }).click();
  await page.getByRole("combobox", { name: "Search for person" }).fill(token);
  await page.getByRole("option", { name: new RegExp(name) }).click();
  await form.getByTestId("party-role").click();
  await page.getByRole("option", { name: "Champion", exact: true }).click();
  await form.getByLabel("Note (optional)").fill("Signs the cheques");
  await form.getByRole("button", { name: "Add", exact: true }).click();

  const row = people.getByTestId("record-party");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(name);
  await expect(row).toContainText("Champion");
  await expect(row).toContainText("Signs the cheques");

  // On the person's page, every record they are on and as what.
  await open(page, `/people/${personId}?tab=overview`);
  const on = page.getByTestId("parties-on");
  await expect(on).toContainText(`Engine ${token}`);
  await expect(on).toContainText("Champion");
  await on.getByRole("link", { name: `Engine ${token}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Engine ${token}`);

  await open(page, `${dealUrl.replace(/^https?:\/\/[^/]+/, "")}?tab=people`);
  await page
    .getByTestId("record-parties")
    .getByRole("button", { name: `Take ${name} off as champion` })
    .click();
  await expect(page.getByTestId("record-parties")).toContainText("No one yet");
  await open(page, `/people/${personId}?tab=overview`);
  await expect(page.getByTestId("parties-on")).toContainText("Not on any record yet");
});
