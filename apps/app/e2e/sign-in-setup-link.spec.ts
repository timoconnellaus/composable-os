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
  await expect.poll(() => calls.length).toBeGreaterThan(0);
  expect(
    calls.every((call) => call.status === 200),
    JSON.stringify(calls),
  ).toBe(true);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});
