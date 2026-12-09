// Stage 79 step 10 (ADR 1000, U26): a record page's tabs are questions, named by key. The app
// draws the tabs the host returns (`view.recordViews`' `pageTabs`) in the preset's order, each
// label once, with sections from several packs under one tab, and a link from before named tabs
// (`?tab=history`, `?tab=x:leads.personLeads`) opens the tab that now holds it.
//
// The e2e server runs hosts/fixture, so this is the fixture's contact page (stage 92 Part D), with
// the packs installed here (Leads adds to Sales; a person's deals are parties since stage 89 step 5,
// drawn on the person page by issue #720, so Sales holds one pack's section here). Jobs' and
// Bookings' tabs are there when another spec has installed those packs. Sections from several packs
// under one tab, and the whole page, are proven at the host (packages/core/test/record-tabs.test.ts).
import { expect, test } from "@playwright/test";
import { createPerson, open, unique } from "./helpers.ts";

test("a contact's page shows the preset's tabs, joined sections and old links", async ({
  page,
}) => {
  const token = unique("tabs");
  const id = await createPerson(page, { given: "Katherine", family: `Johnson${token}` });

  // The fixture's tabs, in its order; Jobs' and Bookings' only when another spec installed those
  // packs. Each label once (U26).
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toHaveText("Timeline");
  const labels = await tabs.allTextContents();
  const order = ["Timeline", "Overview", "Sales", "Jobs", "Bookings", "Payments", "Paperwork"];
  expect(labels.filter((l) => order.includes(l))).toEqual(order.filter((l) => labels.includes(l)));
  for (const always of ["Timeline", "Overview", "Sales", "Payments", "Paperwork"]) {
    expect(labels).toContain(always);
  }
  expect(new Set(labels).size).toBe(labels.length);
  // It opens on the first: the timeline and its composer.
  await expect(page.getByRole("tab", { name: "Timeline" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("form", { name: "Add activity" })).toBeVisible();

  // Sales holds what the packs add: Leads' list, alone, so drawn without a section heading.
  await page.getByRole("tab", { name: "Sales" }).click();
  await expect(page).toHaveURL(/tab=sales/);
  await expect(page.getByRole("tabpanel", { name: "Sales" })).toContainText("No leads yet");

  // Overview holds what needs attention; a task added there is counted on the tab.
  await page.getByRole("tab", { name: "Overview" }).click();
  await expect(page.getByTestId("person-attention")).toContainText("Nothing needs attention");
  await page.getByTestId("person-attention").getByRole("button", { name: "Add task" }).click();
  const dialog = page.getByRole("form", { name: "New task" });
  await dialog.getByLabel("Title").fill(`Call back ${token}`);
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("person-attention")).toContainText(`Call back ${token}`);
  // The tab is named with its count, which sits beside its word.
  await expect(page.getByRole("tab", { name: "Overview 1" })).toBeVisible();

  // Links from before named tabs open the tab that holds what they opened.
  await open(page, `/people/${id}?tab=history`);
  await expect(page.getByRole("tab", { name: "Paperwork" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("list", { name: "Change history" })).toBeVisible();
  await open(page, `/people/${id}?tab=x:leads.personLeads`);
  await expect(page.getByRole("tab", { name: "Sales" })).toHaveAttribute("aria-selected", "true");
  await open(page, `/people/${id}?tab=tasks`);
  await expect(page.getByRole("tab", { name: /Overview/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
