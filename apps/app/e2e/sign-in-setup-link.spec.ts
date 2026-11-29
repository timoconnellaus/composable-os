// A signed-out visitor opens a first-admin setup link (`/sign-in#first-admin=<token>`, stage 66
// step 9). The page reads the token and takes it out of the address bar, and the router then
// runs the page's guard again in the browser: `getSession` (session.public.ts) over HTTP, with no
// session. Release v0.1.0-beta.16 refused it 401, and the page became "Something went wrong!"
// (the request middleware judged a function by a file TanStack Start never gives it). A 200 sign-in
// page proves nothing here: it renders its server functions in-process.
import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("a signed-out visitor's setup link keeps the sign-in page, its session call answered", async ({
  page,
}) => {
  const calls: { url: string; status: number }[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/_serverFn/"))
      calls.push({ url: response.url(), status: response.status() });
  });
  await page.goto(`/sign-in#first-admin=${"a".repeat(40)}`);
  // The token is read and dropped from the address bar.
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("button", { name: /Sign in|Create account/ })).toBeVisible();
  // Every call of the whole load, once the page has stopped asking: at least the guard's
  // getSession, and not one answered anything but 200.
  await page.waitForLoadState("networkidle");
  expect(calls.length, "the page's guard called getSession over HTTP").toBeGreaterThan(0);
  expect(
    calls.filter((call) => call.status !== 200),
    JSON.stringify(calls),
  ).toEqual([]);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in|Create account/ })).toBeVisible();
});
