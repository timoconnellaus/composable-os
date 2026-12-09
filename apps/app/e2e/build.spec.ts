// The builder (stage 87 step 1, ADR 1090): an admin opens Build from the frame's link, asks the
// builder (the scripted stand-in on role `build`, AI_FAKE_MODEL) for a new dashboard for the whole
// business, sees it in the checklist and the draft, publishes it, finds it in the app, then goes
// back from History and publishes that. Step 2: the new dashboard is there at once in the preview,
// the business's app on a copy of its data, and nowhere live until Publish; on a phone, Chat and
// Preview are two tabs with Publish in the top bar. Step 6: the admin points at a row of a list in
// the preview, and its names go with the next message.
import { expect, type Frame, type Page, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

/** The preview frame, once it is on the preview hostname (it shows before its first page loads). */
async function previewFrame(page: Page): Promise<Frame> {
  const onPreview = () => page.frames().find((f) => f.url().includes("preview.localhost"));
  await expect.poll(() => Boolean(onPreview()), { timeout: 15_000 }).toBe(true);
  const frame = onPreview();
  if (!frame) throw new Error("the preview frame is not on the preview hostname");
  return frame;
}

test("an admin builds, publishes and goes back", async ({ page }) => {
  await open(page, "/");
  await page.getByTestId("open-build").click();
  await expect(page.getByTestId("build-page")).toBeVisible();
  const name = `Front desk ${unique()}`;
  // The preview opens on a copy of the business's data, signed in as the admin.
  const frameEl = page.getByTestId("build-preview-frame");
  await expect(frameEl).toBeVisible();
  await expect(
    page.frameLocator('[data-testid="build-preview-frame"]').locator("body"),
  ).not.toBeEmpty();
  await page.getByTestId("build-input").fill(`Add a dashboard called ${name}`);
  await page.getByTestId("build-send").click();
  const reply = page.getByTestId("build-reply").last();
  await expect(reply).toContainText(`In the draft: New dashboard: ${name}`);
  await expect(reply.getByTestId("build-checklist")).toContainText(`New dashboard: ${name}`);
  // The draft's list is behind Changes, beside the preview.
  await page.getByTestId("build-open-changes").click();
  await expect(page.getByTestId("build-changes")).toContainText(`New dashboard: ${name}`);
  await expect(page.getByTestId("build-checks")).toContainText("Checks passed");
  await page.keyboard.press("Escape");

  // In the preview at once (the change applied to the copy), at a phone's width too. The frame
  // shows before its first page has loaded: wait for the preview hostname.
  const frame = await previewFrame(page);
  await frame.goto(new URL("/dashboards", frame.url()).toString());
  await expect(frame.getByText(name).first()).toBeVisible();
  await page.getByTestId("build-width-phone").click();
  await expect(frameEl).toHaveAttribute("data-width", "phone");
  await page.getByTestId("build-width-desktop").click();

  // Publish: the dialog lists the change and what the checks said.
  await page.getByTestId("build-publish").click();
  const dialog = page.getByTestId("publish-dialog");
  await expect(dialog).toContainText(`New dashboard: ${name}`);
  await dialog.getByTestId("publish-confirm").click();
  const notice = page.getByTestId("build-notice");
  await expect(notice).toContainText(/Published version \d+/);
  const version = Number(/Published version (\d+)/.exec((await notice.textContent()) ?? "")?.[1]);
  await expect(page.getByTestId("build-draft-pill")).toHaveCount(0);
  // History has the new version at once, never the list from before Publish.
  await page.getByRole("button", { name: "History" }).click();
  await expect(
    page.getByTestId("build-history").getByTestId("build-version").first(),
  ).toContainText(`Version ${version}`);
  await expect(page.getByTestId("build-history")).not.toContainText("Nothing published yet");
  await page.keyboard.press("Escape");

  // It is live in the app.
  await page.getByRole("link", { name: /Back to the app/ }).click();
  await open(page, "/dashboards");
  await expect(page.getByText(name).first()).toBeVisible();

  // History goes back: a draft of the reverse, shown in the dialog, then published.
  // Build renders in the browser only (`ssr: false`): wait for the page, not for hydration.
  await page.goto("/build");
  await expect(page.getByTestId("build-page")).toBeVisible();
  await page.getByRole("button", { name: "History" }).click();
  await page
    .getByTestId("build-history")
    .getByRole("button", {
      name: version === 1 ? "Go back to before version 1" : `Go back to version ${version - 1}`,
    })
    .click();
  // The draft is the business's own: on a retry it may also hold the failed attempt's change.
  await expect(dialog).toContainText(/Going back undoes (this change|these \d+ changes)/);
  await expect(dialog).toContainText(`Undo: New dashboard: ${name}`);
  await dialog.getByTestId("publish-confirm").click();
  await expect(notice).toContainText(`Published version ${version + 1}`);
  await open(page, "/dashboards");
  await expect(page.getByText(name)).toHaveCount(0);
});

test("an admin points at something in the preview and asks about it", async ({ page }) => {
  // Build renders in the browser only (`ssr: false`): wait for the page, not for hydration.
  await page.goto("/build");
  await expect(page.getByTestId("build-page")).toBeVisible();
  await expect(page.getByTestId("build-preview-frame")).toBeVisible();
  // The frame shows before its first page has loaded: wait for the preview hostname.
  const frame = await previewFrame(page);
  await frame.goto(new URL("/people", frame.url()).toString());
  const row = frame.getByTestId("data-table").locator("tbody tr[data-point]").first();
  await expect(row).toBeVisible();

  // Pointing outlines what can be pointed at; a click takes the row instead of opening it.
  await page.getByTestId("build-point").click();
  await expect(page.getByTestId("build-point")).toHaveAttribute("data-state", "on");
  await expect(frame.getByTestId("preview-pointing")).toHaveCount(1);
  await row.click();
  await expect(frame.getByTestId("preview-pointing")).toHaveCount(0);
  await expect(page.getByTestId("build-point")).toHaveAttribute("data-state", "off");
  expect(new URL(frame.url()).pathname).toBe("/people");

  // A chip in the message box, sent with the next message into the turn's tail. The row is named
  // by its record's title, never its cells' text run together.
  const name = String(JSON.parse((await row.getAttribute("data-point")) ?? "{}").label ?? "");
  expect(name).not.toBe("");
  await expect(row).toContainText(name);
  const chip = page.getByTestId("build-pointed").first();
  await expect(chip).toContainText(`People table · ${name}`);
  await expect(chip).not.toContainText("—");
  await page.getByTestId("build-input").fill("What am I pointing at?");
  await page.getByTestId("build-send").click();
  const reply = page.getByTestId("build-reply").last();
  await expect(reply).toContainText("You pointed at:");
  await expect(reply).toContainText("object person");
  await expect(reply).toContainText(`record "${name}"`);
  await expect(page.getByTestId("build-message").last().getByTestId("build-pointed")).toContainText(
    "People table ·",
  );
});

test("an admin adds a new kind of record through the builder and publishes it", async ({
  page,
}) => {
  // Stage 87 step 3: the builder writes the business's own extension, checks it and records one
  // change, installed on the preview copy at once and on live only at Publish.
  // Not ending in "s": the builder reads a trailing s as a plural ("Projects" is a Project).
  const id = `proj${unique()}`.toLowerCase().replace(/s+$/, "");
  const label = id.charAt(0).toUpperCase() + id.slice(1);
  const list = `/x/${id}.${id}`;
  await page.goto("/build");
  await expect(page.getByTestId("build-page")).toBeVisible();
  await expect(page.getByTestId("build-preview-frame")).toBeVisible();
  await page.getByTestId("build-input").fill(`Add a record called ${label}`);
  await page.getByTestId("build-send").click();
  const reply = page.getByTestId("build-reply").last();
  await expect(reply).toContainText(`In the draft: New record: ${label}`);
  await expect(reply.getByTestId("build-checklist")).toContainText(`New record: ${label}`);
  await expect(reply.getByTestId("build-checklist")).toContainText("Record");

  // On the copy at once: the new record's list in the preview, and nowhere live yet.
  const frame = await previewFrame(page);
  await frame.goto(new URL(list, frame.url()).toString());
  await expect(frame.getByRole("heading", { name: `${label}s` }).first()).toBeVisible();

  // Publish says what happens to live data: a new kind of record, empty.
  await page.getByTestId("build-publish").click();
  const dialog = page.getByTestId("publish-dialog");
  await expect(dialog).toContainText(`New record: ${label}`);
  await expect(dialog).toContainText(`${label}: a new kind of record, empty`);
  // The count says as many things as the list holds.
  const things = await dialog.getByTestId("publish-live-shape").locator("li").count();
  await expect(dialog.getByTestId("publish-live-lead")).toHaveText(
    `${things} ${things === 1 ? "thing changes" : "things change"} in your live data:`,
  );
  await dialog.getByTestId("publish-confirm").click();
  await expect(page.getByTestId("build-notice")).toContainText(/Published version \d+/);

  // It is live in the app.
  await open(page, list);
  await expect(page.getByRole("heading", { name: `${label}s` }).first()).toBeVisible();
});

test("on a phone, the builder's Chat and Preview are two tabs, with Publish in the top bar", {
  tag: "@phone",
}, async ({ page }) => {
  // The tabs are the phone's layout: a desktop shows Chat and Preview side by side.
  test.skip(test.info().project.name !== "phone", "the phone's layout");
  // Build renders in the browser only (`ssr: false`): wait for the page, not for hydration.
  await page.goto("/build");
  await expect(page.getByTestId("build-page")).toBeVisible();
  await expect(page.getByTestId("build-publish")).toBeVisible();
  // The top bar is one row: Build, the draft and Publish, the rest in the menu.
  const heading = await page.getByRole("heading", { name: "Build" }).boundingBox();
  const publish = await page.getByTestId("build-publish").boundingBox();
  expect(Math.abs((publish?.y ?? 0) - (heading?.y ?? 0))).toBeLessThan(24);
  await expect(page.getByTestId("build-open-changes")).toBeHidden();
  await page.getByTestId("build-menu").click();
  await page.getByRole("menuitem", { name: "History" }).click();
  await expect(page.getByTestId("build-history")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("build-input")).toBeVisible();
  await expect(page.getByTestId("build-preview")).toBeHidden();
  await page.getByTestId("build-tab-preview").click();
  await expect(page.getByTestId("build-preview-frame")).toBeVisible();
  await expect(page.getByTestId("build-input")).toBeHidden();
  await expect(page.getByTestId("build-publish")).toBeVisible();
  await page.getByTestId("build-tab-chat").click();
  await expect(page.getByTestId("build-input")).toBeVisible();
});
