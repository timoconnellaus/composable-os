// Today, the first screen (stage 79 step 8, ADR 1000): an admin lands on Today, not a dashboard,
// sees the day's numbers, ticks off a task due today and undoes it, and approves a change that
// was waiting for them, without leaving the page. Dashboards no longer offer "Set as Home".
import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, open, unique } from "./helpers.ts";
import { seedChangeSet } from "./mcp.ts";

/** The smallest target a thumb can hit (U10, D4). */
const TARGET = 44;

async function expectTarget(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(TARGET);
}

/** A task of the signed-in person's, due today in the browser's zone. */
async function taskDueToday(page: Page, title: string) {
  const today = await page.evaluate(() => new Intl.DateTimeFormat("en-CA").format(new Date()));
  const response = await page.request.post("/api/v1/op/task.create", {
    data: { title, dueAt: today },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status(), (await response.text()).slice(0, 300)).toBe(200);
}

test("an admin lands on Today, ticks a task and approves a waiting change", async ({
  page,
  baseURL,
}) => {
  await open(page, "/");
  const title = `Call the plumber ${unique()}`;
  await taskDueToday(page, title);
  const seeded = await seedChangeSet(page, baseURL ?? "");

  // The first screen is Today, with the day under its name, not a dashboard.
  await open(page, "/");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByTestId("dashboard")).toHaveCount(0);
  const today = page.getByTestId("today");

  // The numbers across the business: the host's own for this person, each a target a thumb can
  // hit (a slice's numbers are in its group, stage 86 Part D).
  const numbers = today.getByRole("region", { name: "Across the business" });
  const waitingTile = numbers.locator('[data-today-item="host.approvals"]');
  await expect(waitingTile).toContainText("Waiting for you");
  await expectTarget(waitingTile);
  // A number opens what is behind it.
  const notices = numbers.locator('[data-today-item="host.notices"]');
  await expect(notices).toBeVisible();

  // Tasks: the one due today is ticked in one tap, counted as done, and Undo brings it back.
  // Tasks and approvals first (stage 86 Part D), each its own section.
  await expect(today.getByRole("region", { name: "Your tasks and approvals" })).toBeVisible();
  const tasks = today.getByRole("region", { name: "Your tasks", exact: true });
  const task = tasks.getByRole("listitem").filter({ hasText: title });
  await expect(task).toHaveAttribute("data-task-status", "open");
  await expectTarget(task);
  await task.getByRole("checkbox", { name: `Done: ${title}` }).click();
  await expect(task).toHaveAttribute("data-task-status", "done");
  await expect(tasks.getByTestId("today-tasks-count")).toContainText("1 done");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(task).toHaveAttribute("data-task-status", "open");
  await expect(tasks.getByTestId("today-tasks-count")).not.toContainText("done");
  // Done for good, so it is not left for the next run.
  await task.getByRole("checkbox", { name: `Done: ${title}` }).click();
  await expect(task).toHaveAttribute("data-task-status", "done");

  // Waiting for you: the tile goes to the section, and the change is approved there. A delete is
  // high risk, so the button takes two presses (ADR 0345).
  await waitingTile.click();
  const waiting = today.getByRole("region", { name: "Waiting for you", exact: true });
  await expect(waiting.getByRole("heading", { level: 3 })).toBeFocused();
  const set = waiting.getByRole("region", { name: new RegExp(seeded.title) });
  await expect(set).toContainText("2 need review");
  await set.getByRole("button", { name: "Approve 2 changes" }).click();
  await set.getByRole("button", { name: "Confirm: approve 2 changes" }).click();
  await expect(set.getByTestId("decision-result")).toHaveText("Applied 2 changes.");
  await expectNoHorizontalScroll(page);

  // It applied: the second person has the tag.
  await open(page, `/people/${seeded.people[1]?.id}`);
  await expect(page.getByText(seeded.tag).first()).toBeVisible();

  // Dashboards live at /dashboards, and none can be made the first screen.
  await open(page, "/dashboards/dsh_overview");
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await page.getByTestId("dashboard-actions").click();
  await expect(page.getByRole("menuitem", { name: "Make a copy" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Set as Home" })).toHaveCount(0);
});
