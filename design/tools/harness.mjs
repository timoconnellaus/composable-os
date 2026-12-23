// The two pages that draw the code's screens and shared parts, served by Vite and opened in
// Chromium: apps/screens/frames.html draws a screen in a state of its fixture (mockups.mjs) and
// apps/screens/parts.html one shared part (parts-a11y.mjs). Needs the install's Vite and Playwright.
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SCREENS = join(ROOT, "apps/screens");
// The window a desk's dialog opens in. A dialog centres on the browser's window, not on the page,
// so a dialog over a page taller than this is centred on a window this high.
const DIALOG_WINDOW = 648;

/** Vite serving apps/screens, and a browser page to open its pages on. */
async function serve({ scale, context: options = {}, timeout }) {
  const require = createRequire(join(SCREENS, "package.json"));
  const { createServer } = await import(require.resolve("vite"));
  const playwright = await import(require.resolve("@playwright/test"));
  const chromium = playwright.chromium ?? playwright.default.chromium;
  const server = await createServer({
    configFile: join(SCREENS, "vite.config.ts"),
    root: SCREENS,
    server: { port: 0, strictPort: false, hmr: false, watch: null },
    resolve: {
      alias: [{ find: /^#\//, replacement: `${join(ROOT, "apps/app/src")}/` }],
      // One React: packages/ui's Radix parts and the page must share it.
      dedupe: ["react", "react-dom"],
    },
    logLevel: process.env.SCREENS_DEBUG ? "error" : "silent",
  });
  await server.listen();
  const base = `http://localhost:${server.httpServer?.address().port}`;
  // Linux rounds each letter to whole pixels unless told not to: a word is as wide in CI as on a Mac.
  const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
  const newPage = async (more = {}) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: scale,
      locale: "en-AU",
      reducedMotion: "reduce",
      ...options,
      ...more,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    // SCREENS_DEBUG=1 prints what the page says (a module that did not load names its error there).
    if (process.env.SCREENS_DEBUG) page.on("console", (m) => console.error(`[page] ${m.text()}`));
    return {
      page,
      /** Opens one of the pages and waits until it can draw. */
      async goto(path) {
        await page.goto(`${base}/${path}`);
        await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
          timeout: 120000,
        });
      },
    };
  };
  return {
    newPage,
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/** The page that draws screens, opened. `another(context)` opens one more beside it. */
export async function openScreens({ scale = 2, context = {} } = {}) {
  // The stories' gyms and trades are in Sydney: a fixture's times (ISO, as an operation gives
  // them) are drawn in its zone, whatever the machine's.
  const { newPage, close } = await serve({
    scale,
    context: { timezoneId: "Australia/Sydney" },
    timeout: 30000,
  });
  const another = async (more) => screensOn(await newPage(more));
  return { ...(await another(context)), another, close };
}

async function screensOn({ page, goto }) {
  // The phone's theme is fixed when its modules load: a phone screen in another brand or in the
  // dark is drawn on a page whose address names it (frames/brand.ts).
  let address = "";
  const open = async (query = address) => {
    address = query;
    await goto(`frames.html${query}`);
  };
  await open();
  const render = async (spec) => {
    // The window is the page's width, so the screen's md: classes follow the mock-up's width.
    const wide = Math.max(spec.width, 320);
    await page.setViewportSize({ width: wide, height: Math.max(spec.height, 400) });
    await page.mouse.move(wide - 1, 1);
    const query =
      spec.native && (spec.brand !== "Composable OS" || spec.theme === "dark")
        ? `?${new URLSearchParams({ brand: spec.brand, theme: spec.theme })}`
        : "";
    if (query !== address) await open(query);
    // A dialog centres on a desk's window (DIALOG_WINDOW), not on a page taller than one.
    await page.evaluate(
      (top) => {
        let tag = document.getElementById("dialog-window");
        if (!tag) {
          tag = document.createElement("style");
          tag.id = "dialog-window";
          document.head.append(tag);
        }
        tag.textContent = top
          ? `[data-slot="dialog-content"],[data-slot="alert-dialog-content"]{top:${top}px}`
          : "";
      },
      spec.page && !spec.native && spec.height > DIALOG_WINDOW ? DIALOG_WINDOW / 2 : 0,
    );
    return page.evaluate((s) => window.__renderFrame(s), spec);
  };
  return {
    page,
    open,
    render,
    /** Draws a screen at rest: again on a fresh page if it did not draw, and with nothing focused. */
    async draw(spec) {
      const once = () => render(spec).catch((error) => ({ ok: false, error: String(error) }));
      let result = await once();
      if (!result.ok) {
        await open();
        result = await once();
      }
      if (result.ok)
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          getSelection()?.removeAllRanges();
        });
      return result;
    },
  };
}

/** The page that draws shared parts, opened, with the files at `warm` loaded ahead. */
export async function openParts({ warm = [] } = {}) {
  const { newPage, close } = await serve({ scale: 1, timeout: 15000 });
  const { page, goto } = await newPage();
  await goto("parts.html");
  // Load every part once, then start again: Vite bundles what they need on the first load and
  // reloads the page when it has, which must not happen while a part is read.
  if (warm.length) {
    await page.evaluate((paths) => window.__warm(paths), warm).catch(() => {});
    await page.waitForTimeout(3000);
    await goto("parts.html");
  }
  const drawOn = (page) => ({
    page,
    async render(spec) {
      // A breakpoint is the window's width: the part's md: classes follow it. A part that fills
      // the window (a sheet, a dialog's overlay) names the window it is drawn in: [width, height].
      const [wide, high] = Array.isArray(spec.viewport)
        ? spec.viewport
        : [spec.viewport ?? 1440, 1000];
      const now = page.viewportSize();
      if (now?.width !== wide || now?.height !== high)
        await page.setViewportSize({ width: wide, height: high });
      // The pointer rests in the window's far corner, off the part: one at the top left would hover it.
      await page.mouse.move(wide - 1, high - 1);
      return page.evaluate((s) => window.__renderPart(s), spec);
    },
  });
  return {
    ...drawOn(page),
    /** One more page to draw on, beside the first. */
    async another() {
      const more = await newPage();
      await more.goto("parts.html");
      return drawOn(more.page);
    },
    close,
  };
}

/** A variant at rest holds no focus: a list that opens gives its chosen item the focus, which is not its look at rest. */
export async function rest(page) {
  await page.evaluate(() => {
    const el = document.activeElement;
    // A field being typed in keeps it: leaving it would end the typing the variant draws.
    if (el instanceof HTMLElement && el !== document.body && !el.matches("input, textarea"))
      el.blur();
  });
}
