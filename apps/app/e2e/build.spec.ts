// The builder (stage 87 step 1, ADR 1090): an admin opens Build from the frame's link, asks the
// builder (the scripted stand-in on role `build`, AI_FAKE_MODEL) for a new dashboard for the whole
// business, sees it in the checklist and the draft, publishes it, finds it in the app, then goes
// back from History and publishes that. Step 2: the new dashboard is there at once in the preview,
// the business's app on a copy of its data, and nowhere live until Publish; on a phone, Chat and
// Preview are two tabs with Publish in the top bar.
import { expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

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

  // In the preview at once (the change applied to the copy), at a phone's width too.
  const frame = page.frames().find((f) => f.url().includes("preview.localhost"));
  if (!frame) throw new Error("the preview frame is not on the preview hostname");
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
  await expect(dialog).toContainText("Going back undoes this change");
  await expect(dialog).toContainText(`Undo: New dashboard: ${name}`);
  await dialog.getByTestId("publish-confirm").click();
  await expect(notice).toContainText(`Published version ${version + 1}`);
  await open(page, "/dashboards");
  await expect(page.getByText(name)).toHaveCount(0);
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
  await expect(page.getByTestId("build-input")).toBeVisible();
  await expect(page.getByTestId("build-preview")).toBeHidden();
  await page.getByTestId("build-tab-preview").click();
  await expect(page.getByTestId("build-preview-frame")).toBeVisible();
  await expect(page.getByTestId("build-input")).toBeHidden();
  await expect(page.getByTestId("build-publish")).toBeVisible();
  await page.getByTestId("build-tab-chat").click();
  await expect(page.getByTestId("build-input")).toBeVisible();
});
