// Finding an element by its name (ADR 1331, stage 105): every element that means something carries
// `data-cos="kind:key"`, written from the metadata it draws (`field:bookings.series.staffMember`,
// `dialog:bookings.series.new`, `action:record.update`). A spec finds it here, never by a new
// test id (`pnpm lint` refuses one, scripts/check-test-ids.mjs).
//
// Playwright's test id attribute stays the old one while the existing specs find elements with
// `getByTestId`; each moves to `byName` when it is next touched.

import type { CosName } from "@composable-os/ui/lib/cos-name";
import type { Locator, Page } from "@playwright/test";

/** The element named `name`, within `scope` (the page, or a part of it). */
export function byName(scope: Page | Locator, name: CosName): Locator {
  return scope.locator(`[data-cos="${name}"]`);
}
