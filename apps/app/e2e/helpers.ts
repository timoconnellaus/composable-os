// Shared steps for the signed-in e2e specs.
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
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
 */
export async function choose(
  trigger: Locator,
  option: string | RegExp,
  options: { exact?: boolean } = {},
): Promise<void> {
  await trigger.click();
  await trigger.page().getByRole("option", { name: option, exact: options.exact }).click();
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

/**
 * Opens a place from the admin's menu (stage 79 step 6, ADR 1000), as a person does: its slice's
 * link across the top when the place is in a slice that is not open (stage 86, ADR 1080), then its
 * entry in the sidebar (the drawer on a phone), then, when `tab` is given and the place has more
 * than one tab, that tab of its strip. The menu is `places.mine`'s: with no preset or a place the
 * preset does not hold, a pack's place is keyed by the place its screens and lists suggest
 * (`team`).
 */
export async function openPlace(page: Page, place: string, tab?: string): Promise<void> {
  const where = await sliceOf(page, place);
  if (where) {
    // Today, or the slice's link: it opens the slice's first place, and the place's own entry is
    // then in the sidebar.
    const key = where === "landing" ? place : where;
    await expect(sliceLink(page, "today")).toBeVisible({ timeout: 30_000 });
    await openSlice(page, key);
  }
  if (where !== "landing") {
    if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
    // Both shells draw the places (a fixed-role account's too, stage 79 step 12).
    const entry = page
      .getByLabel("Main navigation")
      .getByTestId(`place-nav-${place}`)
      .getByRole("link");
    await expect(entry).toBeVisible({ timeout: 30_000 });
    await entry.click();
    if (isPhone(page)) {
      // The drawer closes as the entry is clicked, and its page may open only after the drawer
      // has gone (GitHub's slower runners, 2026-12-22): wait for it to go, then read the entry
      // in the drawer opened again, and close it.
      await expect(entry).toBeHidden();
      await page.getByRole("button", { name: "Toggle navigation" }).click();
    }
    // The entry is current once its place's page is open; its strip draws with it.
    await expect(entry).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
    if (isPhone(page)) {
      await page.keyboard.press("Escape");
      await expect(entry).toBeHidden();
    }
  }
  if (!tab) return;
  const strip = page.getByTestId("place-tabs");
  // A place of one tab has no strip: its entry opened that tab.
  if ((await strip.count()) === 0) return;
  const link = strip.getByRole("tab", { name: tab, exact: true });
  if ((await link.getAttribute("aria-selected")) !== "true") await link.click();
  await expect(link).toHaveAttribute("aria-selected", "true");
}

/**
 * A link across the top (stage 86): Today's (`today`) or a slice's, by its key. The bar's links and
 * the phone's row are both in the page, one hidden at each width: this is the one shown.
 */
export function sliceLink(page: Page, key: string) {
  return page.getByTestId(`slice-link-${key}`).filter({ visible: true });
}

/**
 * Opens a slice (or Today) by its link across the top, and checks the link is then the current
 * one. At a laptop's width the links that do not fit are under More, whose menu closes as a link in
 * it is clicked and takes the link with it: More is opened again to read it.
 */
export async function openSlice(page: Page, key: string): Promise<void> {
  const link = sliceLink(page, key);
  const more = page.getByTestId("slice-links-more");
  const menu = page.getByRole("menu").filter({ has: page.getByTestId(`slice-link-${key}`) });
  const reveal = async () => {
    if ((await link.count()) === 0) await more.click();
  };
  await reveal();
  if ((await link.getAttribute("aria-current")) !== "page") {
    const underMore = (await menu.count()) > 0;
    await link.click();
    if (underMore) {
      await expect(menu).toHaveCount(0);
      await reveal();
    }
    await expect(link).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
  }
  if ((await menu.count()) > 0) {
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  }
}

/**
 * Where a place is reached across the top: its slice's key, `landing` for Today, or null when the
 * person sees no links (one slice, U29, or a menu without slices) or the place is across the
 * business (the sidebar always lists those).
 */
async function sliceOf(page: Page, place: string): Promise<string | null> {
  const response = await page.request.post("/api/v1/op/places.mine", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  if (!response.ok()) return null;
  const { data } = (await response.json()) as {
    data: { landing?: string | null; slices?: { key: string; places: string[] }[] };
  };
  const slices = data.slices ?? [];
  if (slices.length < 2) return null;
  if (data.landing === place) return "landing";
  return slices.find((s) => s.places.includes(place))?.key ?? null;
}

/**
 * Clicks a control of the top bar's end: search, Build, Ask AI or the account menu. On a phone the
 * bar holds only notices, so they are in the drawer, under the menu (docs/design/decisions.md,
 * 2026-12-11).
 */
export async function openFromBar(page: Page, testId: string): Promise<void> {
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByTestId(testId).click();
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
