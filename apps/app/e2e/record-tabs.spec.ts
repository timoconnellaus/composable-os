// Stage 79 step 10 (ADR 1000, U26): a record page's tabs are questions, named by key. The app
// draws the tabs the host returns (`view.recordViews`' `pageTabs`) in the preset's order, each
// label once, with sections from several packs under one tab, and a link from before named tabs
// (`?tab=history`, `?tab=x:leads.personLeads`) opens the tab that now holds it.
//
// The e2e server runs hosts/crm, so this is the crm preset's contact page, with the packs the
// crm installs (Leads adds to Sales; the deals a person is on are under Overview's "On these
// records", ADR 1141). The gym preset's member page (Overview,
// Bookings, Training, Payments, Messages, Paperwork) is proven at the host
// (packages/core/test/record-tabs.test.ts) and seen on staging under COS_PRESET=gym.
import { expect, test } from "@playwright/test";
import { createPerson, open, unique } from "./helpers.ts";

test("a contact's page shows the preset's tabs, joined sections and old links", async ({
  page,
}) => {
  const token = unique("tabs");
  const id = await createPerson(page, { given: "Katherine", family: `Johnson${token}` });

  // The crm preset's tabs first, in its order; a pack another spec installed (Bookings) brings
  // its own after them. Each label once (U26).
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toHaveText("Timeline");
  const labels = await tabs.allTextContents();
  expect(labels.slice(0, 5)).toEqual(["Timeline", "Overview", "Sales", "Payments", "Paperwork"]);
  expect(new Set(labels).size).toBe(labels.length);
  // It opens on the first: the timeline and its composer.
  await expect(page.getByRole("tab", { name: "Timeline" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("form", { name: "Add activity" })).toBeVisible();

  // Sales holds Leads' list alone (a deal's people are its parties now, ADR 1141): one section
  // is the tab itself, with no heading of its own.
  await page.getByRole("tab", { name: "Sales" }).click();
  await expect(page).toHaveURL(/tab=sales/);
  const sales = page.getByTestId("record-tab-sales");
  await expect(sales.getByText("No leads yet")).toBeVisible();
  await expect(sales.getByTestId(/^record-section-/)).toHaveCount(0);

  // Overview joins core's sections: the records they are on (ADR 1141) and what needs
  // attention; a task added there is counted on the tab.
  await page.getByRole("tab", { name: "Overview" }).click();
  const overview = page.getByTestId("record-tab-overview");
  await expect(overview.getByRole("heading", { name: "On these records" })).toBeVisible();
  await expect(page.getByTestId("person-attention")).toContainText("Nothing needs attention");
  await page.getByTestId("person-attention").getByRole("button", { name: "Add task" }).click();
  const dialog = page.getByRole("form", { name: "New task" });
  await dialog.getByLabel("Title").fill(`Call back ${token}`);
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("person-attention")).toContainText(`Call back ${token}`);
  await expect(page.getByRole("tab", { name: /Overview/ })).toContainText("1");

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
