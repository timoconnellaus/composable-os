import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Plugin } from "vite";
import { scene } from "./scene.ts";

// The member's training session on a phone (block programs-native-session) as the docs' pictures
// draw it: through react-native-web, from its preview, on apps/screens' own Vite server (issue
// #693). The preview's session is "Lower body A" of "Strength Base · 8 weeks", dated 2026-03-02.
// The line under the title must write that date with the display helpers, never as it comes.
//
// To show the edges, this test's own Vite plugin lets the page's address set the preview
// session's date (`&date=…`, `&date=none` for no date); the preview itself is unchanged.
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PROGRAM = "Strength Base · 8 weeks";
const ISO = /\b\d{4}-\d{2}-\d{2}\b/;
let base = "";
let close: (() => Promise<void>) | null = null;

const sessionDate: Plugin = {
  name: "i693-session-date",
  transform(code, id) {
    if (!id.split("?")[0]?.endsWith("/apps/screens/previews/data/programs.ts")) return null;
    return `${code}
{
  const asked = new URLSearchParams(globalThis.location?.search ?? "").get("date");
  if (asked !== null) lowerToday.date = asked === "none" ? null : asked;
}
`;
  },
};

// A calendar date is never shifted by a zone: read the screen where midnight UTC is still the
// day before.
test.use({ timezoneId: "America/New_York" });

test.beforeAll(async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: `${ROOT}apps/screens/vite.config.ts`,
    root: `${ROOT}apps/screens`,
    plugins: [sessionDate],
    server: { port: 0, strictPort: false, hmr: false, watch: null },
    logLevel: "warn",
  });
  await server.listen();
  const address = server.httpServer?.address();
  base = `http://localhost:${typeof address === "object" && address ? address.port : 4323}`;
  close = () => server.close();
});

test.afterAll(async () => {
  await close?.();
});

async function open(page: Page, date?: string) {
  const query = date === undefined ? "" : `&date=${encodeURIComponent(date)}`;
  await page.goto(`${base}/?block=programs-native-session${query}`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
    timeout: 60_000,
  });
  await expect(page.getByText("Lower body A").first()).toBeVisible();
}

/** The line under the session's title: its program, its class and its date. */
const subtitle = (page: Page) => page.getByText(/^Strength Base · 8 weeks/).first();

/** The day as the display helpers write it, with or without its weekday and year. */
const day = (weekday: string, date: number, month: string, year: number) =>
  new RegExp(
    `^${PROGRAM} · (?:${weekday.slice(0, 3)}(?:${weekday.slice(3)})? )?${date} ${month.slice(0, 3)}(?:${month.slice(3)})?(?: ${year})?$`,
  );

test("the training session writes its date as a reader reads it", { tag: "@phone" }, async ({
  page,
}) => {
  test.setTimeout(240_000);

  await scene(
    page,
    "Given Lower body A on 2 March 2026, when it opens, then the line under the title reads Strength Base · 8 weeks · 2 Mar 2026",
    async () => {
      await open(page);
      await expect(subtitle(page)).toHaveText(day("Monday", 2, "March", 2026));
    },
  );

  await scene(page, "Then the raw form 2026-03-02 is nowhere on the screen", async () => {
    await expect(page.getByText("2026-03-02")).toHaveCount(0);
    expect(await page.locator("body").innerText()).not.toMatch(ISO);
  });

  await scene(
    page,
    "When the session is opened a second time, then the date is written the same way",
    async () => {
      await page.reload();
      await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
        timeout: 60_000,
      });
      await expect(subtitle(page)).toHaveText(day("Monday", 2, "March", 2026));
      expect(await page.locator("body").innerText()).not.toMatch(ISO);
    },
  );

  await scene(
    page,
    "Given a session on 31 December 2026, read in New York, then it says 31 Dec 2026, not the day before",
    async () => {
      await open(page, "2026-12-31");
      await expect(subtitle(page)).toHaveText(day("Thursday", 31, "December", 2026));
      await expect(page.getByText(/30 Dec/)).toHaveCount(0);
      expect(await page.locator("body").innerText()).not.toMatch(ISO);
    },
  );

  await scene(
    page,
    "Given a session on 1 January 2027, then it says 1 Jan 2027, in the right year",
    async () => {
      await open(page, "2027-01-01");
      await expect(subtitle(page)).toHaveText(day("Friday", 1, "January", 2027));
      expect(await page.locator("body").innerText()).not.toMatch(ISO);
    },
  );

  await scene(
    page,
    "Given a session with no date, then the line reads only Strength Base · 8 weeks, with no stray dot or empty date",
    async () => {
      await open(page, "none");
      await expect(subtitle(page)).toHaveText(PROGRAM);
      await expect(page.getByText(/null|undefined|Invalid Date|NaN/)).toHaveCount(0);
    },
  );

  await scene(
    page,
    "Given a session whose date can't be read, then the line shows no date rather than the unreadable text",
    async () => {
      await open(page, "someday");
      await expect(subtitle(page)).toHaveText(PROGRAM);
      await expect(page.getByText(/someday|Invalid Date|NaN/)).toHaveCount(0);
    },
  );

  await scene(
    page,
    "Back on Lower body A, then the rest of the screen is unchanged: the title, the sets done and the program line",
    async () => {
      await open(page);
      await expect(page.getByText("Lower body A").first()).toBeVisible();
      // The sets done are each exercise's own ("4 of 4 done"), since the session's screen from the
      // design (stage 96) dropped the whole session's count.
      await expect(page.getByText(/^\d+ of \d+ done$/).first()).toBeVisible();
      await expect(subtitle(page)).toHaveText(day("Monday", 2, "March", 2026));
    },
  );
});
