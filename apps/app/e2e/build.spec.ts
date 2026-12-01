// The builder (stage 87 step 1, ADR 1090): an admin opens Build from the frame's link, asks the
// builder (the scripted stand-in on role `build`, AI_FAKE_MODEL) to rename the business, sees the
// change in the checklist and the draft, publishes it, finds it in the app, then goes back from
// History and publishes that. Desktop only: the phone layout arrives with the preview (step 2).
import { expect, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

test("an admin builds, publishes and goes back", async ({ page }) => {
  await open(page, "/settings/general");
  const before = (await page.getByText(/ · /).first().textContent())?.split(" · ")[0] ?? "";
  await open(page, "/");
  await page.getByTestId("open-build").click();
  await expect(page.getByTestId("build-page")).toBeVisible();
  // Start from an empty draft (the specs share one database).
  const name = `Harbour Physio ${unique()}`;
  await page.getByTestId("build-input").fill(`Call the business ${name}`);
  await page.getByTestId("build-send").click();
  const reply = page.getByTestId("build-reply").last();
  await expect(reply).toContainText(`In the draft: Business name: ${name}`);
  await expect(reply.getByTestId("build-checklist")).toContainText(`Business name: ${name}`);
  await expect(page.getByTestId("build-changes")).toContainText(`Business name: ${name}`);
  await expect(page.getByTestId("build-checks")).toContainText("Checks passed");

  // Publish: the dialog lists the change and what the checks said.
  await page.getByTestId("build-publish").click();
  const dialog = page.getByTestId("publish-dialog");
  await expect(dialog).toContainText(`Business name: ${name}`);
  await dialog.getByTestId("publish-confirm").click();
  const notice = page.getByTestId("build-notice");
  await expect(notice).toContainText(/Published version \d+/);
  const version = Number(/Published version (\d+)/.exec((await notice.textContent()) ?? "")?.[1]);
  await expect(page.getByTestId("build-draft-pill")).toHaveCount(0);

  // It is live in the app.
  await page.getByRole("link", { name: /Back to the app/ }).click();
  await open(page, "/settings/general");
  await expect(page.getByText(`${name} · `)).toBeVisible();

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
  await expect(dialog).toContainText(`Undo: Business name: ${name}`);
  await dialog.getByTestId("publish-confirm").click();
  await expect(notice).toContainText(`Published version ${version + 1}`);
  await open(page, "/settings/general");
  await expect(page.getByText(`${name} · `)).toHaveCount(0);
  if (before && before !== "No name yet")
    await expect(page.getByText(`${before} · `)).toBeVisible();
});
