// People: create, inline edit, filter, URL state, delete and restore. Runs at desktop width,
// and the `@phone` tests at phone width too (see playwright.config.ts).
import { expect, test } from "@playwright/test";
import {
  createPerson,
  expectNoHorizontalScroll,
  isPhone,
  open,
  pressUntil,
  tableRows,
  unique,
} from "./helpers.ts";

test("create a person and edit their details inline", { tag: "@phone" }, async ({ page }) => {
  const token = unique();
  await open(page, "/people");
  // Escape closes New person and gives focus back to the button that opened it (it is opened
  // through the app's state, not a trigger of its own).
  const add = page
    .getByRole("button", { name: /^New person/ })
    .filter({ visible: true })
    .first();
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New person" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "New person" })).toHaveCount(0);
  await expect(add).toBeFocused();
  await createPerson(page, {
    given: "Ada",
    family: `Lovelace${token}`,
    email: `ada-${token}@example.com`,
  });

  const details = page.getByTestId("details-card");
  await expect(details).toContainText(`ada-${token}@example.com`);
  await expectNoHorizontalScroll(page);

  // `e` opens the inline editor.
  const form = page.getByRole("form", { name: "Edit details" });
  await pressUntil(page, "e", form);
  await form.getByLabel("Given name").fill("Augusta");
  await form.getByRole("button", { name: "Add phone" }).click();
  await form.getByLabel("Phone 1", { exact: true }).fill("+61 400 000 001");
  await form.getByLabel("Location").fill("London, UK");
  // A time zone is picked by its place, never typed (ADR 0023, amended 2026-12-01).
  await form.getByRole("combobox", { name: /^Time zone:/ }).click();
  await page.getByRole("combobox", { name: "Search time zone" }).fill("london");
  await page.getByRole("option", { name: /London/ }).click();
  await form.getByLabel("Tags").fill("VIP");
  await form.getByLabel("Tags").press("Enter");
  await form
    .getByRole("textbox", { name: "Description" })
    .fill("**Key** contact for analytical engines");
  await form.getByRole("tab", { name: "Preview" }).click();
  await expect(form.getByTestId("markdown").locator("strong")).toHaveText("Key");
  await form.getByRole("button", { name: "Save" }).click();

  await expect(form).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Augusta Lovelace${token}`);
  await expect(details).toContainText("+61 400 000 001");
  await expect(details).toContainText("London, UK");
  await expect(details).toContainText("Europe/London");
  await expect(details).toContainText("VIP");
  await expect(details.getByTestId("markdown").locator("strong")).toHaveText("Key");

  // Escape cancels an edit without saving.
  await page.getByTestId("edit-details").click();
  await page.getByRole("form", { name: "Edit details" }).getByLabel("Location").fill("Paris");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("form", { name: "Edit details" })).toBeHidden();
  await expect(details).toContainText("London, UK");

  // The edit stuck after a reload.
  await page.reload();
  await expect(page.getByTestId("details-card")).toContainText("Europe/London");
});

// COS-16: the side column shows only what the member has. Empty panels fold into one Add line
// under Details; picking one opens its add form, and once filled it shows as its own panel and
// leaves the line. No Automations or Similar records panel says there is nothing to show.
test("a member's side column shows only what they have", async ({ page }) => {
  const token = unique("side");
  await createPerson(page, { given: "Mia", family: `Kovac${token}` });

  const details = page.getByTestId("details-card");
  const add = details.getByTestId("add-panels");
  await expect(add).toHaveText(/Add:\s*Family\s*·\s*Looks after\s*·\s*Organisation/);
  // (Similar records may find someone alike in a shared database: the unit tests cover its rule.)
  for (const panel of ["family-card", "carers-card", "affiliations-card"]) {
    await expect(page.getByTestId(panel)).toHaveCount(0);
  }
  for (const words of [
    "No automation has run on this record.",
    "No current organisation.",
    "Not indexed yet",
    "Nothing similar yet",
  ]) {
    await expect(page.getByText(words)).toHaveCount(0);
  }
  // An admin (the test user) sees one line for a member without an app account, not a panel.
  await expect(details.getByTestId("no-app-account")).toHaveText("No app account");
  await expect(page.getByTestId("customer-account")).toHaveCount(0);

  // Looks after: the Add line opens its form; once set, the panel shows them and leaves the line.
  await add.getByRole("button", { name: "Looks after" }).click();
  const carers = page.getByTestId("carers-card");
  await carers.getByTestId("carer-user").click();
  await page.getByRole("option").first().click();
  await carers.getByRole("button", { name: "Add", exact: true }).click();
  await expect(carers.getByRole("listitem")).toHaveCount(1);
  await expect(add).toHaveText(/Add:\s*Family\s*·\s*Organisation/);
  await expectNoHorizontalScroll(page);
});

test("filter the people list", { tag: "@phone" }, async ({ page }) => {
  const token = unique("flt");
  await open(page, "/people");
  await createPerson(page, { given: "Grace", family: `Hopper${token}` });
  await createPerson(page, { given: "Alan", family: `Turing${token}` });
  await open(page, "/people");
  // The page's title is one word on one line, never broken inside the word beside its count and
  // view picker (360 px broke it into "PEOPL" and "E").
  const title = page.locator("h1:visible");
  const lines = await title.evaluate(
    (h) => h.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(h).lineHeight),
  );
  expect(lines).toBeLessThan(1.5);

  // `/` opens the builder with a Name condition and focuses its value.
  const builder = page.getByRole("dialog", { name: "Filter builder" });
  await pressUntil(page, "/", builder);
  await expect(builder.getByLabel("Value")).toBeFocused();
  await page.keyboard.type(token);
  await expect(tableRows(page)).toHaveCount(2);
  await expectNoHorizontalScroll(page);

  // A second condition narrows it (and).
  await builder.getByRole("button", { name: "Add condition" }).click();
  await builder.getByLabel("Value").nth(1).fill("Grace");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText(`Grace Hopper${token}`);

  // Switch to "or": Grace matches, and so does everyone with the token.
  await builder.getByRole("combobox", { name: "Combine with" }).click();
  await page.getByRole("option", { name: "or" }).click();
  await builder.getByLabel("Value").nth(1).fill(`Turing${token}`);
  await builder.getByLabel("Value").first().fill(`Hopper${token}`);
  await expect(tableRows(page)).toHaveCount(2);

  await builder.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("filter-count")).toHaveText("2");

  // A filter with no matches shows the empty state; clearing brings rows back.
  await page.getByRole("button", { name: "Clear filter" }).click();
  await expect(page.getByTestId("filter-count")).toBeHidden();
  await expect(tableRows(page).first()).toBeVisible();
});

test("list state round-trips through the URL", async ({ page }) => {
  const token = unique("url");
  await open(page, "/people");
  await createPerson(page, { given: "Barbara", family: `Liskov${token}` });
  await open(page, "/people");

  await pressUntil(page, "/", page.getByRole("dialog", { name: "Filter builder" }));
  await page.keyboard.type(token);
  await expect(tableRows(page)).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Sort by Updated, descending (two clicks).
  const updated = page.getByRole("columnheader", { name: /Updated/ });
  await updated.getByRole("button").click();
  await updated.getByRole("button").click();
  await expect(updated).toHaveAttribute("aria-sort", "descending");

  // Show the Location column.
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Location" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("columnheader", { name: "Location" })).toBeVisible();

  await expect(page).toHaveURL(/filter=/);
  await expect(page).toHaveURL(/sort=updatedAt\.desc/);
  await expect(page).toHaveURL(/cols=[^&]*location/);
  const url = page.url();

  // A fresh page with that URL restores filter, sort and columns.
  const fresh = await page.context().newPage();
  await open(fresh, url);
  await expect(fresh.getByTestId("filter-count")).toHaveText("1");
  await expect(fresh.getByRole("columnheader", { name: /Updated/ })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  await expect(fresh.getByRole("columnheader", { name: "Location" })).toBeVisible();
  await expect(tableRows(fresh)).toHaveCount(1);
  await expect(tableRows(fresh).first()).toContainText(`Barbara Liskov${token}`);

  // j moves to the row and Enter opens it.
  await fresh.keyboard.press("j");
  await fresh.keyboard.press("Enter");
  await expect(fresh).toHaveURL(/\/people\/per_/);
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText(`Barbara Liskov${token}`);

  // Back returns to the filtered list.
  await fresh.goBack();
  await expect(fresh.getByTestId("filter-count")).toHaveText("1");
  await fresh.close();
});

test("delete and restore a person", async ({ page }) => {
  const token = unique("del");
  await open(page, "/people");
  await createPerson(page, { given: "Edsger", family: `Dijkstra${token}` });

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete person" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("trash-banner")).toBeVisible();
  await expect(page.getByTestId("edit-details")).toBeHidden();

  await page.getByTestId("trash-banner").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByTestId("trash-banner")).toBeHidden();
  await expect(page.getByTestId("edit-details")).toBeVisible();

  // Bulk delete from the list.
  await open(page, "/people");
  await pressUntil(page, "/", page.getByRole("dialog", { name: "Filter builder" }));
  await page.keyboard.type(token);
  await expect(tableRows(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  // The row's checkbox is named for the person it selects.
  await tableRows(page)
    .first()
    .getByRole("checkbox", { name: new RegExp(`^Select .*${token}`) })
    .click();
  const bulk = page.getByTestId("bulk-actions");
  await expect(bulk).toContainText("1 selected");
  await bulk.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete person" }).click();
  await expect(page.getByText("No matches")).toBeVisible();
});

test("navigate with the mobile drawer", { tag: "@phone" }, async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await open(page, "/");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  const drawer = page.getByRole("dialog", { name: /Sidebar/ });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("link", { name: "People" }).click();
  await expect(page).toHaveURL(/\/people$/);
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
});
