// Shared steps for the signed-in e2e specs.
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

/** A short unique token, so specs can share the local database across runs. */
export function unique(prefix = ""): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Opens a path and waits until React has hydrated (shortcuts and clicks work). */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached({ timeout: 30_000 });
}

/** Presses a shortcut until `target` shows (the first press can land before hydration ends). */
export async function pressUntil(page: Page, key: string, target: Locator): Promise<void> {
  await expect(async () => {
    if (!(await target.isVisible())) await page.keyboard.press(key);
    await expect(target).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

/** The page never scrolls sideways (wide tables scroll inside their own container). */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/**
 * Chooses `option` in a dropdown: the shared select (packages/ui's, the same in blocks as
 * ui-select), which is drawn by the app, so a browser's `selectOption` does not drive it.
 */
export async function choose(
  trigger: Locator,
  option: string | RegExp,
  options: { exact?: boolean } = {},
): Promise<void> {
  await trigger.click();
  await trigger.page().getByRole("option", { name: option, exact: options.exact }).click();
}

export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) < 768;
}

/** The caller's menu as the host answers it (`places.mine`): what the frame draws. */
export interface MyMenu {
  landing: { key: string; label: string } | null;
  slices: {
    key: string;
    label: string;
    home: { route: string };
    places: { key: string; label: string }[];
    settingsRoute: string | null;
  }[];
  across: { key: string; label: string }[];
  places: { key: string; label: string; tabs: { label: string; parts: { route: string }[] }[] }[];
}

/** The signed-in person's `places.mine`. */
export async function myMenu(page: Page): Promise<MyMenu> {
  const response = await page.request.post("/api/v1/op/places.mine", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { data: MyMenu }).data;
}

/**
 * Follows a link across the top (stage 86 Part C) by its test id: in the bar, or under "More"
 * when it did not fit (a narrow window, the assistant docked beside); on a phone, in the row that
 * scrolls under the bar.
 */
export async function followTopLink(page: Page, id: string): Promise<void> {
  const row = isPhone(page)
    ? page.getByTestId("slice-links-phone")
    : page.getByTestId("slice-links");
  await expect(row).toBeVisible({ timeout: 30_000 });
  const link = row.getByTestId(id);
  if ((await link.count()) > 0) {
    await link.click();
    return;
  }
  await row.getByTestId("slice-links-more").click();
  await page.getByRole("menu").getByTestId(id).click();
}

/** Opens a slice from the links across the top: lands on its home. */
export async function openSlice(page: Page, slice: string): Promise<void> {
  await followTopLink(page, `slice-link-${slice}`);
  await expect(page).toHaveURL(new RegExp(`/home/${slice}$`), { timeout: 30_000 });
}

/**
 * Opens a place from the admin's menu (stage 79 step 6, ADR 1000; slices, stage 86 Part C), as a
 * person does: Today from the top bar, a slice's place from its slice's link across the top and
 * then its entry in the sidebar, a place across the business from the sidebar (the drawer on a
 * phone); then, when `tab` is given and the place has more than one tab, that tab of its strip.
 * A person who sees one slice has no links: their sidebar holds Today and the slice's places.
 */
export async function openPlace(page: Page, place: string, tab?: string): Promise<void> {
  const menu = await myMenu(page);
  const links = menu.slices.length > 1;
  const slice = menu.slices.find((s) => s.places.some((p) => p.key === place));
  const today = links && menu.landing?.key === place;
  if (today) {
    await followTopLink(page, "frame-today");
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    if (tab) await openTab(page, tab);
    return;
  }
  if (links && slice) await openSlice(page, slice.key);
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  // Both shells draw the sidebar (a fixed-role account's too, stage 79 step 12).
  const entry = page.getByTestId(`place-nav-${place}`).getByRole("link");
  // A slice lists five places; the rest are under "More" (the menu cap per role), which opens
  // in place. The e2e host installs more packs than a product ships, so a place may be there.
  const over = slice ? slice.places.findIndex((p) => p.key === place) >= 5 : false;
  if (over && slice) {
    const more = page.getByTestId(`slice-more-${slice.key}`).getByRole("button").first();
    await expect(more).toBeVisible({ timeout: 30_000 });
    if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  }
  await expect(entry).toBeVisible({ timeout: 30_000 });
  await entry.click();
  // The entry is current once its place's page is open; its strip draws with it.
  await expect(entry).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
  if (tab) await openTab(page, tab);
}

/** Opens a tab of the place open now, from its strip (none: a place of one tab). */
async function openTab(page: Page, tab: string): Promise<void> {
  const strip = page.getByTestId("place-tabs");
  // A place of one tab has no strip: its entry opened that tab.
  if ((await strip.count()) === 0) return;
  const link = strip.getByRole("tab", { name: tab, exact: true });
  if ((await link.getAttribute("aria-selected")) !== "true") await link.click();
  await expect(link).toHaveAttribute("aria-selected", "true");
}

/**
 * Today's link: across the top when there are slice links, else the sidebar's first entry (the
 * drawer on a phone, which this opens).
 */
export async function todayLink(page: Page): Promise<Locator> {
  const menu = await myMenu(page);
  if (menu.slices.length > 1) {
    const row = isPhone(page)
      ? page.getByTestId("slice-links-phone")
      : page.getByTestId("slice-links");
    return row.getByTestId("frame-today");
  }
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  return page.getByTestId(`place-nav-${menu.landing?.key ?? "today"}`).getByRole("link");
}

/** The tabs of the place open now (none for a place of one tab). */
export function placeTabs(page: Page) {
  return page.getByTestId("place-tabs").getByRole("tab");
}

/**
 * Opens a shipped pack's staff screen through the admin's own menu: the place it is in (`place`,
 * its key) and its tab, then waits until the screen has drawn.
 */
export async function openScreen(page: Page, place: string, label: string): Promise<void> {
  await open(page, "/");
  await openPlace(page, place, label);
  // Today (`/`) shows a screen of its own, today's checklists, and stays drawn until the opened
  // screen's page is ready: wait for Today to go, so what follows is the screen that was opened.
  await page.waitForURL(/\/s\//);
  await expect(page.getByTestId("today")).toHaveCount(0, { timeout: 30_000 });
  await waitForScreen(page);
}

/** Waits until the screen on the page has loaded its code and its data. */
export async function waitForScreen(page: Page): Promise<void> {
  await expect(page.locator("[data-screen]")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-screen] [aria-busy="true"]')).toHaveCount(0, {
    timeout: 30_000,
  });
}

/** Calls an operation on the host's HTTP surface as `request`'s session; its data, or throws. */
async function surface<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

export interface StaffAccount {
  id: string;
  name: string;
  context: BrowserContext;
  page: Page;
}

/**
 * A member of staff in their own browser: signed up, given a pack role and grants by the admin
 * (`admin`'s session), signed in. Close `context` when done.
 */
export async function staffAccount(
  browser: Browser,
  admin: Page,
  baseURL: string,
  name: string,
  options: { packRole?: string; grants?: string[]; timezoneId?: string } = {},
): Promise<StaffAccount> {
  const origin = new URL(baseURL).origin;
  const email = `${unique("staff")}@example.com`;
  const password = "staff-password-not-secret";
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    ...(options.timezoneId ? { timezoneId: options.timezoneId } : {}),
  });
  const signUp = await context.request.post("/api/auth/sign-up/email", {
    data: { name, email, password },
    headers: { origin },
  });
  expect(signUp.ok(), await signUp.text()).toBe(true);
  const users = await surface<{ items: { id: string }[] }>(admin.request, "user.list", {
    filter: { field: "email", op: "eq", value: email },
  });
  const id = users.items[0]?.id as string;
  if (options.packRole) {
    await surface(admin.request, "user.setPackRole", { id, role: options.packRole });
  }
  if (options.grants?.length) {
    await surface(admin.request, "user.setPermissions", { id, permissions: options.grants });
  }
  const signedIn = await context.request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { origin },
  });
  expect(signedIn.ok(), await signedIn.text()).toBe(true);
  return { id, name, context, page: await context.newPage() };
}

/**
 * A time zone where it is now between 02:00 and 21:59, so a class an hour or two from now is
 * today's there whatever time the suite runs: the host decides "today" by the class's zone.
 */
export function daytimeZone(): string {
  for (const zone of [
    "UTC",
    "Asia/Tokyo",
    "America/New_York",
    "Asia/Kolkata",
    "Pacific/Honolulu",
  ]) {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
    );
    if (hour >= 2 && hour <= 21) return zone;
  }
  return "UTC";
}

/**
 * Every call the page makes that the host refuses (a 403, or an operation's `forbidden`), from now
 * on: a fixed-role account's shell makes none (stage 47).
 */
export function watchRefusals(page: Page): { refused: string[]; settled: () => Promise<void> } {
  const refused: string[] = [];
  const reading: Promise<void>[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin !== new URL(page.url() || response.url()).origin) return;
    if (!url.pathname.startsWith("/_serverFn") && !url.pathname.startsWith("/api/")) return;
    if (response.status() === 403) {
      refused.push(url.pathname);
      return;
    }
    reading.push(
      response
        .text()
        .then((text) => {
          if (!/"forbidden"/.test(text)) return;
          // The operation the admin's server function was asked to call (its serialised input).
          const body = response.request().postData() ?? "";
          const asked = /"s":"([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+)"/.exec(body)?.[1];
          refused.push(`${asked ?? url.pathname} on ${new URL(page.url()).pathname}`);
        })
        .catch(() => undefined),
    );
  });
  return {
    refused,
    settled: async () => {
      await page.waitForLoadState("networkidle");
      await Promise.all(reading);
    },
  };
}

/**
 * Creates a person through the `c` dialog on People and waits for their record page. (On a record
 * page `c` adds a task, so this opens the list first.)
 */
export async function createPerson(
  page: Page,
  person: { given: string; family?: string; email?: string },
): Promise<string> {
  if (!/\/people\/?(\?.*)?$/.test(page.url())) await open(page, "/people");
  const dialog = page
    .getByRole("dialog", { name: "New person" })
    .and(page.locator("[data-state=open]"));
  await pressUntil(page, "c", dialog);
  await dialog.getByLabel("Given name").fill(person.given);
  if (person.family) await dialog.getByLabel("Family name").fill(person.family);
  if (person.email) await dialog.getByLabel("Email").fill(person.email);
  // "Create anyway" when the name matches someone already there (a duplicate warning).
  await dialog.getByRole("button", { name: /^Create (person|anyway)$/ }).click();
  await expect(page).toHaveURL(/\/people\/per_/);
  // Wait out the closing animation, so a following create cannot grab the closing dialog.
  // (data-state flips to closed before the animation ends, so wait for the element to go.)
  await expect(page.getByRole("dialog", { name: "New person" })).toHaveCount(0);
  const name = [person.given, person.family].filter(Boolean).join(" ");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("/people/")[1]?.split("?")[0] ?? "";
}

/** The rows of the list table (excluding the header). */
export function tableRows(page: Page) {
  return page
    .getByRole("table", { name: "People" })
    .locator("tbody tr:not(:has([data-testid=empty-state]))");
}

/** Drags `source` onto `target`; on phones (touch) uses the card's own "Move to" menu instead. */
export async function moveCard(page: Page, source: Locator, target: Locator, menuChoice: string) {
  if (isPhone(page)) {
    // The menu can re-render while the board settles; reopen it until the choice takes.
    await expect(async () => {
      if (!(await page.getByRole("menuitem", { name: menuChoice }).isVisible())) {
        await source.getByRole("button", { name: /^Move / }).click();
      }
      await page.getByRole("menuitem", { name: menuChoice }).click({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    return;
  }
  await source.dragTo(target);
}
