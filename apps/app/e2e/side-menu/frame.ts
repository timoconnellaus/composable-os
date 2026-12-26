// What the one side menu's specs share (ADR 2700): the host's answer for the person signed in, and
// a reading of the frame with axe.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

interface Part {
  route: string;
}
interface Tab {
  label: string;
  parts: Part[];
}
interface MenuPage {
  key: string;
  label: string;
  tabs: Tab[];
}
export interface Mine {
  places: { key: string; tabs: Tab[] }[];
  side: {
    areas: {
      key: string;
      label: string;
      pages: MenuPage[];
      settings: { label: string; route: string } | null;
    }[];
    add: { key: string; label: string }[];
    bar: string[];
    more: boolean;
    settings: {
      back: string;
      groups: { label: string; entries: { label: string; route: string }[] }[];
    } | null;
  };
}

/** The person's menu as the host answers it. The switch is on, so it has a side menu. */
export async function mine(page: Page): Promise<Mine> {
  const response = await page.request.post("/api/v1/op/places.mine", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as { data: Mine };
  expect(data.side, "the switch is on").toBeTruthy();
  return data;
}

/** The words of the links in `scope`, as they are read. */
export const words = async (links: Locator) =>
  (await links.allTextContents()).map((text) => text.trim());

/** A part of the frame has no fault axe finds: names, roles, contrast. */
export async function expectReadable(page: Page, selector: string): Promise<void> {
  // Read once a fade has ended: half drawn, every colour is a paler one.
  await expect
    .poll(() =>
      page
        .locator(selector)
        .evaluate(
          (part) =>
            part
              .getAnimations({ subtree: true })
              .filter((a) => a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY).length,
        ),
    )
    .toBe(0);
  const { violations } = await new AxeBuilder({ page })
    .include(selector)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    selector,
  ).toEqual([]);
}

/** A record made through the host, as the signed-in owner. */
export async function made(page: Page, object: string, values: Record<string, unknown>) {
  const response = await page.request.post("/api/v1/op/record.create", {
    data: { object, values },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status(), await response.text()).toBe(200);
  return ((await response.json()) as { data: { id: string } }).data;
}
