// Stage 4a: view types and dashboards, desktop and phone. A calendar drag moves a task's due date;
// a list offers only the view types its object declares; the Overview renders, follows its filters and clicks through to the
// records it counted; "Describe a widget" (with the local stand-in model) builds a widget. The
// board, record tab, panel and extension settings run on the Deals extension in deals.spec.ts.
import { expect, test } from "@playwright/test";
import {
  businessZone,
  createPerson,
  dayIn,
  expectNoHorizontalScroll,
  isPhone,
  open,
  pickDay,
  pressUntil,
  unique,
} from "./helpers.ts";

const q = (value: unknown) => encodeURIComponent(JSON.stringify(value));

/** A calendar date (`YYYY-MM-DD`) `days` later. */
function addDays(day: string, days: number): string {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

test("calendar: dragging a task to another day changes its due date", { tag: "@phone" }, async ({
  page,
}) => {
  const title = `Calendar ${unique()}`;
  // Both days are in this month's grid, and the task ends on today or later, because the agenda
  // lists from today on: today to tomorrow, or on the last day of a month yesterday to today.
  // The calendar's days are the business's, whatever zone the browser is in.
  const now = dayIn(await businessZone(page));
  const tomorrow = addDays(now, 1);
  const lastDayOfMonth = tomorrow.slice(0, 7) !== now.slice(0, 7);
  const today = lastDayOfMonth ? addDays(now, -1) : now;
  const other = lastDayOfMonth ? now : tomorrow;
  await open(page, "/tasks?tab=all");
  const dialog = page.getByRole("dialog", { name: "New task" });
  await pressUntil(page, "c", dialog);
  await dialog.getByLabel("Title").fill(title);
  await pickDay(dialog.getByLabel("Due date"), today);
  await dialog.getByRole("button", { name: /Add task|Create task|Save/ }).click();
  await expect(dialog).toHaveCount(0);

  const layout = { dateField: "dueAt", mode: "month", cardFields: [] };
  await open(
    page,
    `/tasks?tab=all&vt=calendar&layout=${q(layout)}&filter=${q({ field: "title", op: "eq", value: title })}`,
  );
  const from = page.getByTestId(`calendar-day-${today}`);
  const to = page.getByTestId(`calendar-day-${other}`);
  const event = from.getByTestId("calendar-event").filter({ hasText: title });
  await expect(event).toBeVisible();
  if (isPhone(page)) {
    await event.getByRole("button", { name: /to another date/ }).click();
    await pickDay(page.getByRole("button", { name: /^New date/ }), other);
    await page.getByRole("button", { name: "Move", exact: true }).click();
  } else {
    // Both days in view before the drag: scrolling while dragging drops nothing (the month's last
    // row can sit below the fold under a place's tab strip).
    await to.scrollIntoViewIfNeeded();
    await event.dragTo(to);
  }
  await expect(to.getByTestId("calendar-event").filter({ hasText: title })).toBeVisible();
  await expect(from.getByTestId("calendar-event").filter({ hasText: title })).toHaveCount(0);

  // Week and agenda modes show it too.
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("calendar-agenda")).toContainText(title);
});

test("a list offers only the view types its object supports (ADR 1051)", async ({ page }) => {
  // Shop's items have a picture and no date or state: a table or a gallery, never a calendar.
  await page.request.post("/api/v1/op/extension.install", {
    data: { id: "shop", shipped: true },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const name = unique("Gallery tee ");
  const created = await page.request.post("/api/v1/op/record.create", {
    data: { object: "shop.item", values: { name, whereSold: "both", category: "Clothing" } },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(created.status()).toBe(200);
  await open(page, "/x/shop.item");
  await expect(page.getByTestId("view-type-table")).toBeVisible();
  await expect(page.getByTestId("view-type-calendar")).toHaveCount(0);
  await expect(page.getByTestId("view-type-board")).toHaveCount(0);
  await page.getByTestId("view-type-gallery").click();
  await expect(page.getByTestId("gallery")).toBeVisible();
  await expect(page.getByTestId("gallery-card").filter({ hasText: name })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // People have no picture field: a link asking for a gallery shows a table, and says why.
  await createPerson(page, { given: "Grace", family: `Gallery${unique()}` });
  await open(page, `/people?vt=gallery&layout=${q({ cardFields: ["jobTitle"] })}`);
  await expect(page.getByRole("table", { name: "People" })).toBeVisible();
  await expect(page.getByTestId("view-type-fallback")).toHaveText(
    "Shown as a table: this list cannot be a gallery.",
  );
  await expect(page.getByTestId("view-type-gallery")).toHaveCount(0);
});

test("the Overview renders, follows its filters and clicks through", { tag: "@phone" }, async ({
  page,
}) => {
  // `/` is Today (today.spec.ts); the Overview is a dashboard like any other.
  await open(page, "/dashboards/dsh_overview");
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  const kpi = page.getByTestId("widget-people-added");
  await expect(kpi.getByTestId("kpi-value")).toBeVisible();
  await expect(page.getByTestId("widget-activities-by-type")).toBeVisible();
  await expectNoHorizontalScroll(page);

  // All time: the URL keeps the filter, and the KPI counts every person.
  await page.getByTestId("filter-date").click();
  await page.getByRole("option", { name: "All time" }).click();
  await expect(page).toHaveURL(/filters=/);
  await expect(kpi.getByTestId("kpi-change")).toHaveCount(0);
  // Results are cached for 60 s; refresh so the count includes people other specs just added.
  await kpi.getByRole("button", { name: /actions$/ }).click();
  await page.getByRole("menuitem", { name: "Refresh" }).click();
  await expect(kpi.getByText("cached")).toHaveCount(0);
  const counted = (await kpi.getByTestId("kpi-value").innerText()).trim();

  // Clicking the KPI opens People filtered to exactly those records.
  await kpi.getByRole("button", { name: /Open the/ }).click();
  await expect(page).toHaveURL(/\/people\?filter=/);
  await expect(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
  await expect(page.getByTestId("page-header")).toContainText(`${counted} people`);
});

test("describe a widget with the local model, and save it to a new dashboard", async ({ page }) => {
  const title = `Describe ${unique()}`;
  await open(page, "/dashboards");
  await page.getByTestId("new-dashboard").click();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

  await page.getByTestId("edit-dashboard").click();
  await page.getByTestId("add-widget").click();
  const editor = page.getByTestId("widget-editor");
  await editor.getByRole("tab", { name: "Describe a widget" }).click();
  await editor.getByLabel("What should it show?").fill("a bar chart of tasks by status");
  await editor.getByTestId("describe-widget").click();
  await expect(editor.getByTestId("widget-preview")).toBeVisible();
  await expect(editor).toContainText("Tasks by status");
  await editor.getByTestId("save-widget").click();
  await expect(editor).toHaveCount(0);

  const widget = page.getByTestId("widget-tasks-by-status");
  await expect(widget).toBeVisible();
  await expect(widget.locator(".recharts-bar-rectangle").first()).toBeVisible();

  // Admins see its SQL.
  await widget.getByRole("button", { name: /actions$/ }).click();
  await page.getByRole("menuitem", { name: "View SQL" }).click();
  await expect(page.getByTestId("widget-sql")).toContainText("FROM rec_task");
});
