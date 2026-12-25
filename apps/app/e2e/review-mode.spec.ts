// Stage 105 step 3 (ADR 1331) end to end, one journey: on local development an admin opens the New
// weekly class dialog, turns review mode on with its keys (an open dialog takes the pointer from
// the top bar), holds Option over the Coach field and sees its name, pins a comment there, and finds it in
// the side panel with its chain, width, theme and role; the comment is kept with what the screen
// was, and the admin marks it done.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";
import { byName } from "./names.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

interface Comment {
  id: string;
  number: number;
  words: string;
  state: string;
  chain: string[];
  element: string;
  width: number;
  theme: string;
  role: string;
  address: string;
  madeByName: string | null;
}

test("an admin pins a review comment on the weekly class form's Staff member field, then marks it done", async ({
  page,
}) => {
  test.setTimeout(180_000);
  for (const id of ["bookings", "feedback"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
  const words = `The coach belongs on the class, not the weekly class ${unique()}`;

  await open(page, "/x/bookings.series");
  const review = page.getByRole("button", { name: /^Review/ });
  await expect(review).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "New weekly class" }).first().click();
  const dialog = byName(page, "dialog:bookings.series.new");
  await expect(dialog).toBeVisible();

  // On with its keys, the dialog still open.
  await page.keyboard.press("ControlOrMeta+Period");
  const coach = byName(dialog, "field:bookings.series.staffMember");
  await coach.hover();
  // Without Option the page works as usual: no outline, nothing pinned.
  await expect(page.getByText("field:bookings.series.staffMember", { exact: true })).toHaveCount(0);
  await page.keyboard.down("Alt");
  await coach.hover({ position: { x: 20, y: 10 } });
  await expect(page.getByText("field:bookings.series.staffMember", { exact: true })).toBeVisible();

  // With Option held a click pins, and does not press: the dialog stays open.
  await coach.click({ modifiers: ["Alt"] });
  await page.keyboard.up("Alt");
  await page.getByRole("textbox", { name: "Comment" }).fill(words);
  await page.getByRole("button", { name: "Pin comment" }).click();
  await expect(dialog).toBeVisible();

  // The side panel opens the comment: its chain, and what the screen was.
  await expect(page.getByRole("heading", { name: /^Comment \d+$/ })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(words)).toBeVisible();
  await expect(page.getByText("dialog:bookings.series.new")).toBeVisible();
  const list = await op<{ comments: Comment[] }>(page.request, "x.feedback.commentList", {});
  const comment = list.comments.find((c) => c.words === words);
  expect(comment).toMatchObject({
    state: "open",
    element: "field:bookings.series.staffMember",
    width: 1280,
    role: "admin",
  });
  expect(comment?.chain[0]).toMatch(/^screen:/);
  expect(comment?.chain.slice(1)).toEqual([
    "dialog:bookings.series.new",
    "field:bookings.series.staffMember",
  ]);
  expect(comment?.address).toContain("/x/bookings.series");
  expect(["light", "dark"]).toContain(comment?.theme);

  // Its pin is on the field, numbered; the admin marks it done and it leaves the list.
  await expect(page.getByRole("button", { name: `Open comment ${comment?.number}` })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect
    .poll(async () => {
      const after = await op<{ comments: Comment[] }>(page.request, "x.feedback.commentList", {});
      return after.comments.some((c) => c.id === comment?.id);
    })
    .toBe(false);
});
