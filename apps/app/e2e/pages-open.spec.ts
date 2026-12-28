// Every page in the side menu opens finished, or as a skeleton in its own shape (docs/ui-rules.md
// U54, ADR 2900): never waiting words, never an empty page, and nothing in the page jumps as its
// data comes. The host is slowed, so what a person on a slow connection sees is there to look at.
//
// A page that fails here: say on its route what it reads as it opens, and its skeleton
// (`opensWith`, src/lib/page-reads.ts); a pack's screen says its `skeleton` in its manifest.
import { expect, type Page, test } from "@playwright/test";
import { installShipped, open, unique } from "./helpers.ts";
import { type Mine, made, mine } from "./side-menu/frame.ts";

/** How long the host takes to answer here. Long enough that every page is seen waiting. */
const SLOW_MS = 400;
/** A page's skeleton and its content may differ by this much (a layout shift score, web.dev/cls). */
const MOST_SHIFT = 0.1;

interface Seen {
  /** Words that say "wait", as they were on the page. */
  waiting: string[];
  /** The longest the page was drawn with neither words nor a skeleton, in ms. */
  emptyMs: number;
  /** A skeleton was in the page. */
  skeleton: boolean;
  /** The page was on screen, never having waited for what it says it reads. */
  half: boolean;
  /** How far the page's own parts jumped once it was the page open. */
  shift: number;
  /** What jumped, for the message. */
  jumped: string[];
}

interface Watch {
  seen: Seen;
  stop: () => void;
}

type Watched = Window & {
  __pages: Watch;
  __TSR_ROUTER__: {
    navigate: (to: { href: string }) => Promise<void>;
    preloadRoute: (to: { to: "."; href: string }) => Promise<unknown>;
    state: { matches: { loaderData?: unknown }[] };
    options: {
      context: {
        queryClient: {
          isFetching: () => number;
          removeQueries: (which?: { queryKey: string[] }) => void;
        };
      };
    };
  };
};

/** Every page the menu leads to: its areas' pages with their tabs, and the settings. */
function routesOf({ side }: Mine): string[] {
  const routes = [
    ...side.areas.flatMap((area) => [
      ...area.pages.flatMap((p) => p.tabs.flatMap((tab) => tab.parts.map((part) => part.route))),
      ...(area.settings ? [area.settings.route] : []),
    ]),
    ...(side.settings?.groups ?? []).flatMap((g) => g.entries.map((entry) => entry.route)),
  ];
  return [...new Set(routes)];
}

/** One of the host's operations, as the signed-in owner. */
async function op(page: Page, name: string, data: unknown): Promise<{ id: string }> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status(), await response.text()).toBe(200);
  return ((await response.json()) as { data: { id: string } }).data;
}

/** The menu's pages, and one record's page of each kind: a person, an organisation, a pack's own. */
async function pagesOf(page: Page): Promise<string[]> {
  const routes = routesOf(await mine(page));
  // A menu that came back short would pass for having nothing wrong.
  expect(routes.length).toBeGreaterThan(20);
  const person = await op(page, "person.create", { givenName: unique("Robin ") });
  const organisation = await op(page, "organisation.create", { name: unique("Opens ") });
  const type = await made(page, "bookings.classtype", { name: unique("Opens ") });
  return [
    ...routes,
    "/settings/doors",
    `/people/${person.id}`,
    `/people/${person.id}/hold`,
    `/people/${person.id}/warning`,
    `/organisations/${organisation.id}`,
    `/x/bookings.classtype/${type.id}`,
  ];
}

/** Opens a page as a link in the menu does, and says what was on it until its data had come. */
async function openWatched(page: Page, href: string): Promise<Seen> {
  await page.evaluate(async (to) => {
    const w = window as unknown as Watched;
    const seen: Seen = {
      waiting: [],
      emptyMs: 0,
      skeleton: false,
      half: false,
      shift: 0,
      jumped: [],
    };
    let emptySince: number | null = null;
    const look = () => {
      const main = document.querySelector("main");
      const words = main?.innerText.trim() ?? "";
      // Not the placeholder at a long list's end: that is the next page of it, not this one.
      const skeleton = [...(main?.querySelectorAll('[data-slot="skeleton"]') ?? [])].some(
        (part) => !part.closest('[data-cos="part:list.more"]'),
      );
      const wait = /^.*(?:\b(?:loading|please wait|fetching)\b\s*(?:…|\.\.\.|$)).*$/im.exec(words);
      if (wait && !/^finish loading$/i.test(wait[0]) && !seen.waiting.includes(wait[0]))
        seen.waiting.push(wait[0]);
      seen.skeleton ||= skeleton;
      if (words || skeleton) emptySince = null;
      else emptySince ??= performance.now();
      if (emptySince !== null)
        seen.emptyMs = Math.max(seen.emptyMs, Math.round(performance.now() - emptySince));
    };
    const timer = setInterval(look, 25);
    await w.__TSR_ROUTER__.navigate({ href: to });
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    // From here the page is the one asked for: the old page's going is not its jump.
    const shifts = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[];
      }[]) {
        const inPage = entry.sources.filter(({ node }) => node?.parentElement?.closest("main"));
        if (!inPage.length) continue;
        seen.shift += entry.value;
        for (const { node, previousRect, currentRect } of inPage)
          seen.jumped.push(
            `"${node?.textContent?.trim().slice(0, 40)}" from ${Math.round(previousRect.top)} to ${Math.round(currentRect.top)}`,
          );
      }
    });
    shifts.observe({ type: "layout-shift" });
    w.__pages = {
      seen,
      stop: () => {
        clearInterval(timer);
        shifts.disconnect();
        look();
      },
    };
  }, href);
  await settled(page);
  await page.evaluate(() => {
    const w = window as unknown as Watched;
    // What `opensWith` answers when it opens a page is an object that says when all has come.
    const opened = w.__TSR_ROUTER__.state.matches.at(-1)?.loaderData;
    w.__pages.seen.half = typeof opened !== "object";
  });
  return page.evaluate(() => {
    const { seen, stop } = (window as unknown as Watched).__pages;
    stop();
    return seen;
  });
}

/** Nothing has been read for a moment: what the page opens with has come. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const client = (window as unknown as Watched).__TSR_ROUTER__.options.context.queryClient;
    for (let quiet = 0, tries = 0; quiet < 4 && tries < 200; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 75));
      quiet = client.isFetching() ? 0 : quiet + 1;
    }
  });
}

const slow = (page: Page) =>
  page.route(/\/api\/v1\/op\/|\/_serverFn\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    await route.continue().catch(() => undefined);
  });

test("every page in the menu opens as itself on a slow host", async ({ page }) => {
  await open(page, "/");
  await installShipped(page.request, "pipelines").catch(() => undefined);
  const routes = await pagesOf(page);
  test.setTimeout(60_000 + routes.length * 8_000);
  // The code of each page first, as a hover brings it: `vite dev` compiles a page on its first
  // opening, which says nothing about the page.
  for (const route of routes) {
    await page.evaluate((href) => {
      const { navigate } = (window as unknown as Watched).__TSR_ROUTER__;
      return navigate({ href });
    }, route);
    await settled(page);
  }
  await open(page, "/");
  await settled(page);
  await slow(page);

  const faults: string[] = [];
  for (const [i, route] of routes.entries()) {
    if (i % 10 === 9) await page.requestGC();
    const { waiting, emptyMs, shift, jumped } = await openWatched(page, route);
    if (waiting.length) faults.push(`${route} says "${waiting.join('", "')}"`);
    if (emptyMs > 150) faults.push(`${route} is empty for ${emptyMs} ms`);
    if (shift > MOST_SHIFT)
      faults.push(
        `${route} jumps as its data comes (${shift.toFixed(3)}): ${jumped.slice(0, 5).join(", ")}`,
      );
  }
  expect(faults, "docs/ui-rules.md U54").toEqual([]);
});

test("a link pressed while its hover still asks opens as its skeleton", async ({ page }) => {
  await open(page, "/");
  const type = await made(page, "bookings.classtype", { name: unique("Pressed ") });
  const person = await op(page, "person.create", { givenName: unique("Pressed ") });
  await slow(page);
  // A pack's record and its list ask for the kinds of record before anything else, a person's page
  // does not.
  for (const href of [
    `/x/bookings.classtype/${type.id}`,
    "/x/bookings.classtype",
    "/settings/doors",
    `/people/${person.id}`,
  ]) {
    await page.evaluate(async (to) => {
      const router = (window as unknown as Watched).__TSR_ROUTER__;
      await router.navigate({ href: "/notifications" });
      router.options.context.queryClient.removeQueries();
      void router.preloadRoute({ to: ".", href: to });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }, href);
    const { skeleton, emptyMs, shift, half } = await openWatched(page, href);
    expect(skeleton, `${href} draws its skeleton`).toBe(true);
    expect(half, `${href} is drawn before what it reads has come`).toBe(false);
    expect(emptyMs, `${href} is empty`).toBeLessThanOrEqual(150);
    expect(shift, `${href} jumps`).toBeLessThanOrEqual(MOST_SHIFT);
  }
});

test("a filter pressed while its hover still asks leaves the page on screen", async ({ page }) => {
  await open(page, "/people");
  await settled(page);
  // The saved views are asked for first, by the hover, before the rest of the list. Their answer is
  // held until the link is pressed: held longer, the router itself would show the page waiting.
  let release = () => {};
  const pressed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let ready = () => {};
  const answered = new Promise<void>((resolve) => {
    ready = resolve;
  });
  await page.route(/\/_serverFn\//, async (route) => {
    if (!route.request().postData()?.includes("view.list")) return route.continue();
    const response = await route.fetch();
    ready();
    await pressed;
    await route.fulfill({ response });
  });
  const view = "/people?view=not-one";
  await page.evaluate((to) => {
    const router = (window as unknown as Watched).__TSR_ROUTER__;
    router.options.context.queryClient.removeQueries({ queryKey: ["saved-views"] });
    void router.preloadRoute({ to: ".", href: to });
  }, view);
  await answered;
  await page.evaluate((to) => {
    const w = window as unknown as Watched & { __gone: boolean };
    w.__gone = false;
    new MutationObserver(() => {
      w.__gone ||= Boolean(document.querySelector('main [data-slot="page-skeleton"]'));
    }).observe(document.body, { childList: true, subtree: true });
    void w.__TSR_ROUTER__.navigate({ href: to });
  }, view);
  release();
  await expect(page).toHaveURL(/view=not-one/);
  await settled(page);
  const gone = await page.evaluate(() => (window as unknown as { __gone: boolean }).__gone);
  expect(gone, "the whole page went back to its skeleton").toBe(false);
});

test("a page fetched on a hover opens finished", async ({ page }) => {
  await open(page, "/");
  const routes = await pagesOf(page);
  test.setTimeout(60_000 + routes.length * 10_000);
  const faults: string[] = [];
  for (const [i, route] of routes.entries()) {
    if (i % 10 === 9) await page.requestGC();
    // From a page that is not in the menu, so none is already open.
    await page.evaluate(() =>
      (window as unknown as Watched).__TSR_ROUTER__.navigate({ href: "/notifications" }),
    );
    await settled(page);
    // What the menu's link does as it is hovered.
    await page.evaluate((href) => {
      return (window as unknown as Watched).__TSR_ROUTER__.preloadRoute({ to: ".", href });
    }, route);
    await settled(page);
    await slow(page);
    const { skeleton } = await openWatched(page, route);
    await page.unroute(/\/api\/v1\/op\/|\/_serverFn\//);
    if (skeleton) faults.push(`${route} still waits for something it reads as it opens`);
  }
  expect(faults, "docs/ui-rules.md U54: name it in the page's opensWith").toEqual([]);
});
