// Local development's one-click sign-in (src/components/dev-quick-sign-in.tsx): on the dev server
// the sign-in page offers the admin and a coach, and each button signs in at once. A release build
// holds none of it (scripts/check-dev-only-absent.mjs, in `test:built`).
import { expect, test } from "@playwright/test";
import { TEST_USER } from "./test-user.ts";

test.use({ storageState: { cookies: [], origins: [] } });

test("one click signs in as the admin, then as a coach with the coach's menu", async ({ page }) => {
  await page.goto("/sign-in");
  const quick = page.getByTestId("dev-quick-sign-in");
  await expect(quick).toContainText("Local development only");

  await quick.getByRole("button", { name: /^Admin/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("user-menu")).toContainText(TEST_USER.name);

  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page
    .getByTestId("dev-quick-sign-in")
    .getByRole("button", { name: /^Coach/ })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("user-menu")).toContainText("Casey Coach");
  // The coach's small menu: no Settings, which only staff with a full role reach.
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
});
