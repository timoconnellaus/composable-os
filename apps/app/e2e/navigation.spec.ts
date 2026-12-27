// Navigation is quick (ADR 1250): the session, the menu and the objects are cached in the page, so
// following a menu entry asks the host for none of them again, and hovering an entry has already
// loaded the next page's code and data. One journey: hover Settings in the menu, click it, and the
// page opens with no call for the session (`getSession`, the one GET server function) or the menu
// (`places.mine`).
import { expect, type Request, test } from "@playwright/test";
import { open } from "./helpers.ts";

const serverFn = (request: Request) => new URL(request.url()).pathname.startsWith("/_serverFn/");

test("a menu entry opens its page without asking for the session or the menu again", async ({
  page,
}) => {
  await open(page, "/");
  // The shell has read its menu.
  const entry = page.getByRole("link", { name: "Settings", exact: true }).first();
  await expect(entry).toBeVisible();

  await entry.hover();
  // The hover preloads the page (its code; its data is already cached).
  await page.waitForTimeout(500);

  const asked: Request[] = [];
  const watch = (request: Request) => {
    if (serverFn(request)) asked.push(request);
  };
  page.on("request", watch);
  await entry.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  // Your business is drawn from the cached menu at once, with no skeleton.
  await expect(
    page.getByTestId("page-body").getByRole("region", { name: "Your business" }),
  ).toBeVisible();
  await expect(page.getByTestId("page-pending")).toHaveCount(0);
  page.off("request", watch);

  expect(asked.filter((r) => r.method() === "GET").map((r) => r.url())).toEqual([]);
  expect(asked.filter((r) => (r.postData() ?? "").includes("places.mine"))).toHaveLength(0);
});
