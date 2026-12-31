// Shared steps for the signed-in e2e specs.
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import { byName } from "./names.ts";
import { pageStartReport, watchPage } from "./page-start.ts";

/**
 * Installs a shipped pack, as Settings does: when the pack adds its part to a role someone already
 * holds (Rostering to the coach role, stage 79 step 12), the host asks the person installing to
 * confirm those joins (ADR 0990), and they are confirmed. Installed already is fine.
 */
export async function installShipped(request: APIRequestContext, id: string): Promise<void> {
  const install = async (joins?: string[]) => {
    const response = await request.post("/api/v1/op/extension.install", {
      data: { id, shipped: true, ...(joins ? { joins } : {}) },
      headers: { "idempotency-key": crypto.randomUUID() },
    });
    const body = (await response.json()) as {
      error?: { code?: string; details?: { rule?: string; joins?: { key: string }[] } };
    };
    return { status: response.status(), error: body.error };
  };
  let installed = await install();
  if (installed.error?.code === "conflict" && installed.error.details?.rule === "role_join") {
    installed = await install((installed.error.details.joins ?? []).map((j) => j.key));
  }
  if (installed.status !== 200 && installed.error?.code !== "conflict") {
    throw new Error(`installing ${id}: ${JSON.stringify(installed)}`);
  }
}

/** A short unique token, so specs can share the local database across runs. */
export function unique(prefix = ""): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Opens a path and waits until React has hydrated (shortcuts and clicks work). */
export async function open(page: Page, path: string): Promise<void> {
  watchPage(page);
  await page.goto(path);
  try {
    await expect(page.locator("html[data-hydrated]")).toBeAttached({ timeout: 30_000 });
  } catch (error) {
    throw new Error(`${path} did not start.\n${error}\n${await pageStartReport(page)}`);
  }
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
 * A number is always the whole option: "1" is not 10 to 19, 21 or 31.
 */
export async function choose(
  trigger: Locator,
  option: string | RegExp,
  options: { exact?: boolean } = {},
): Promise<void> {
  const exact = options.exact ?? (typeof option === "string" && /^\d+$/.test(option));
  await trigger.click();
  await trigger.page().getByRole("option", { name: option, exact }).click();
}

const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );

/**
 * A birthday that makes someone `age` today: their last one was two months ago, never after the
 * 28th, so it is a day of that month in any year.
 */
export function bornYearsAgo(
  age: number,
  now = Date.now(),
): { day: number; month: number; year: number; iso: string } {
  const last = new Date(now - 60 * 24 * 3_600_000);
  const day = Math.min(last.getUTCDate(), 28);
  const month = last.getUTCMonth() + 1;
  const year = last.getUTCFullYear() - age;
  const two = (n: number) => String(n).padStart(2, "0");
  return { day, month, year, iso: `${year}-${two(month)}-${two(day)}` };
}

/** Chooses a birthday in the shared Day, Month and Year (packages/ui's birth-date). */
export async function chooseBirthDate(
  scope: Page | Locator,
  born: { day: number; month: number; year: number },
): Promise<void> {
  await choose(scope.getByLabel("Day", { exact: true }), String(born.day));
  await choose(scope.getByLabel("Month", { exact: true }), MONTHS[born.month - 1] ?? "");
  await choose(scope.getByLabel("Year", { exact: true }), String(born.year));
}

/**
 * Picks a class's day on a member's timetable, which opens on today: a class hours ahead is
 * tomorrow's late in the evening. The class is kept in UTC.
 */
export async function onItsDay(timetable: Locator, startsAt: string): Promise<void> {
  const day = new Date(startsAt).getUTCDate();
  const name = new RegExp(`^(Today, )?\\w+ ${day} \\w+`);
  const button = timetable.getByRole("radio", { name });
  // Said here when the day is missing, rather than at the test's own limit.
  await expect(button).toBeVisible();
  await button.click();
}

export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) < 768;
}

interface MenuTab {
  label: string;
  parts: { route: string }[];
}
interface MenuPage {
  key: string;
  tabs: MenuTab[];
  views?: boolean;
}

const holding = (tabs: MenuTab[], route: string) =>
  tabs.find((t) => t.parts.some((part) => part.route === route));

/**
 * Opens a place's tab (its first with no `tab`) from the side menu (ADR 2700), as a person does:
 * the area whose page holds it, that page (under the area, on a phone in Menu), then the page's
 * own tab or view. A place is `places.mine`'s: with no preset, or one the preset does not hold, a
 * pack's place is keyed by the place its screens and lists suggest (`team`).
 */
export async function openPlace(page: Page, place: string, tab?: string): Promise<void> {
  const { places, side } = await surface<{
    places: { key: string; tabs: MenuTab[] }[];
    side: { areas: { key: string; pages: MenuPage[] }[]; more: boolean };
  }>(page.request, "places.mine", {});
  const tabs = places.find((p) => p.key === place)?.tabs ?? [];
  const route = (tab ? tabs.find((t) => t.label === tab) : tabs[0])?.parts[0]?.route;
  if (!route) throw new Error(`no tab ${tab ?? ""} in the place ${place}`);
  const area = side.areas.find((a) => a.pages.some((p) => holding(p.tabs, route)));
  const to = area?.pages.find((p) => holding(p.tabs, route));
  if (!area || !to) throw new Error(`the side menu has no page for ${route}`);

  if (isPhone(page) && side.more) {
    await byName(page, "part:foot-menu").click();
    const menu = byName(page, "part:phone-menu");
    const many = area.pages.length > 1;
    await byName(menu, many ? `part:menu-page-${to.key}` : `part:menu-area-${area.key}`).click();
    await expect(menu).toHaveCount(0);
  } else if (isPhone(page)) {
    // Everything they have is along the foot, which then has no Menu.
    await byName(page, `part:foot-${area.key}`).click();
    if (area.pages.length > 1) await byName(page, `part:row-page-${to.key}`).click();
  } else {
    const line = byName(page, `part:side-area-${area.key}`);
    await expect(line).toBeVisible({ timeout: 30_000 });
    await line.click();
    if (area.pages.length > 1) await byName(page, `part:side-page-${to.key}`).click();
  }
  // The page's own tab or view, when it is not the one its line opened.
  const own = holding(to.tabs, route);
  if (to.tabs.length < 2 || !own) return;
  if (to.views) {
    const view = byName(page, "part:page-views").getByRole("link", { name: own.label });
    await view.click();
    await expect(view).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
    return;
  }
  // Two packs' lists may share a name on one page ("Procedures"), so the one with this route.
  const named = to.tabs.filter((t) => t.label === own.label);
  const link = page
    .getByTestId("place-tabs")
    .getByRole("tab", { name: own.label, exact: true })
    .nth(named.indexOf(own));
  await expect(link).toBeVisible({ timeout: 30_000 });
  if ((await link.getAttribute("aria-selected")) !== "true") await link.click();
  await expect(link).toHaveAttribute("aria-selected", "true");
}

/**
 * How many wait for the person on Today, as its line in the menu says it (on a phone, along the
 * foot): 0 when it says none, which it also does while the count is loading.
 */
export async function waitingOnToday(page: Page): Promise<number> {
  const today = byName(page, isPhone(page) ? "part:foot-today" : "part:side-area-today");
  await expect(today).toBeVisible();
  return Number(/(\d+) waiting/.exec((await today.getAttribute("aria-label")) ?? "")?.[1] ?? 0);
}

/** Opens search from the bar: its box, a magnifier on a phone. */
export async function openSearch(page: Page): Promise<void> {
  await byName(page, isPhone(page) ? "part:open-search" : "part:open-palette").click();
}

/** Opens Ask AI from the bar; on a phone it is in Menu. */
export async function openAssistant(page: Page): Promise<void> {
  if (isPhone(page)) await byName(page, "part:foot-menu").click();
  await page.getByTestId("open-assistant").filter({ visible: true }).click();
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
  // One, so a Today still on its way out, with a section from each pack, is waited past.
  await expect(page.locator("[data-screen]")).toHaveCount(1, { timeout: 30_000 });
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
  options: { packRole?: string; grants?: string[]; timezoneId?: string; phone?: boolean } = {},
): Promise<StaffAccount> {
  const origin = new URL(baseURL).origin;
  const email = `${unique("staff")}@example.com`;
  const password = "staff-password-not-secret";
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    ...(options.timezoneId ? { timezoneId: options.timezoneId } : {}),
    ...(options.phone
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : {}),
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

/**
 * Drags `source` onto `target`; on phones (touch) uses the card's own "Move to" menu instead.
 *
 * On desktop it first waits for the board to settle (no column still loading its cards or its
 * count), since a native drag that starts while the board re-renders can miss. It then drags
 * with the mouse, and again if the card is not in `target`. A drop that opens the "missing
 * field" dialog took: it is never dragged again, and the caller answers the dialog.
 */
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
  // The card's title (its link) finds it again once it is in the target column.
  const title = source.getByRole("link").first();
  await expect(title).toBeVisible();
  const cardText = (await title.textContent())?.trim() ?? "";
  // An empty filter would match any card already in the target column.
  expect(cardText, "the card has a title to find it by").not.toBe("");
  const landed = target.getByTestId("board-card").filter({ hasText: cardText });
  const ask = page.getByTestId("missing-field-dialog");
  const board = page.getByTestId("board");
  await expect(board.locator("[data-slot=skeleton]")).toHaveCount(0);
  await expect(board.getByTestId("board-column-count").filter({ hasText: "…" })).toHaveCount(0);
  let tries = 0;
  await expect(async () => {
    if (await ask.isVisible()) return;
    if ((await landed.count()) === 0) {
      if (tries++ < 2) await source.dragTo(target, { timeout: 5_000 });
      else await dispatchDrag(page, source, target);
    }
    await expect(landed.or(ask).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
}

/**
 * The last resort, after two mouse drags missed: a mouse drag that began while the board
 * re-rendered can leave the browser's drag session stuck, so later ones never start. It sends the
 * card and the column the events a mouse drag fires, sharing one DataTransfer, and counts only
 * where a mouse drag could do the same: the card must be draggable, and the column must accept
 * the card on dragover (its handler calls preventDefault) before the drop is sent.
 */
async function dispatchDrag(page: Page, source: Locator, target: Locator) {
  await page.mouse.up();
  await expect(source, "the card can be dragged").toHaveAttribute("draggable", "true");
  const column = await target.elementHandle({ timeout: 5_000 });
  const accepted = await source.evaluate((card, to) => {
    const dataTransfer = new DataTransfer();
    const fire = (element: Element, type: string) => {
      const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });
      element.dispatchEvent(event);
      return event;
    };
    fire(card, "dragstart");
    fire(to, "dragenter");
    const accepts = fire(to, "dragover").defaultPrevented;
    if (accepts) fire(to, "drop");
    fire(card, "dragend");
    return accepts;
  }, column);
  await column.dispose();
  expect(accepted, "the column accepts the dragged card").toBe(true);
}

/** A person's name in its two boxes, First name and Last name: the first word, then the rest. */
export async function fillName(form: Locator, name: string) {
  const [first = "", ...rest] = name.split(" ");
  await form.getByLabel("First name").fill(first);
  await form.getByLabel("Last name").fill(rest.join(" "));
}
