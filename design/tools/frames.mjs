#!/usr/bin/env node
// The frames check (stage 96, ADR 1220): every frame of a code screen against the screen drawn in
// that frame's state. design/frames.json names, for each frame, the screen that draws it (a block's
// generated view, or a waiting screen in apps/screens/waiting/), the fixture state it is drawn with
// and its theme; its width and height are its page's (the layer its shell's page slot holds, or its
// phone app's screen). apps/screens/frames.html draws the screen at 2x in that box; FigCraft draws
// the page from its product file (read only: a run with no --out) and names the layers that differ.
// A frame with a sheet or dialog over its shell is pictured whole: the screen in a window the
// frame's size with the page at its offset, and only the page and the parts over it measured.
// The share of the picture that changed is the parts pictures check's measure: the two pictures'
// difference, the pixels over CHANNEL, worn down by one pixel (ImageMagick's Erode Square:1). A
// frame fails over TOLERANCE percent, or when the sizes differ by more than SIZE_SLACK. A frame a
// screen cannot draw the same way for a stated reason (a map's tiles, a live camera) is listed in
// design/frames-checks.json with why, and counted apart. A frame whose screen draws only part of its
// page (Today's classes under the app's own header) names that part's layer as its "box".
//
// Beside the picture, the structure check (structure.mjs): every part and icon the page holds has
// its rendered component, chosen where the design draws it chosen, and every {field} and word key
// its words, in order; what is missing or extra is named by layer path. A frame passes when both do.
//
//   node design/tools/frames.mjs                    every frame in design/frames.json
//   node design/tools/frames.mjs rostering-week …   these screens' frames (or frame ids)
//   --numbers      also prints what every frame measured
//   --out <dir>    where the pictures go (default .scratch/frames, which git ignores); a failed
//                  frame's two pictures are copied to <dir>/failed/
//   --inventory    rewrites the frame columns of docs/stages/assets/96/screens.md (size, and the
//                  page's faults with --literal and without) from the product files
//
// Not in pnpm lint: it needs the install's Vite and Playwright, and FigCraft (as the parts checks).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { overlaysOfFrame } from "./gen/core.mjs";
import { generate, pageLayer, platformOf } from "./gen/generate.mjs";
import { children, find, node, ROOT, readDocument } from "./gen/read.mjs";
import { collect, compare, expected } from "./structure.mjs";

/** Whether a frame's view (path#Export) was generated with --unwrap: its product parts are its own layers. */
function unwraps(view) {
  const [path, name] = String(view ?? "").split("#");
  if (!path || !existsSync(join(ROOT, path))) return false;
  return readFileSync(join(ROOT, path), "utf8")
    .split("\n")
    .some(
      (l) =>
        l.startsWith("// @generated") && l.includes(` --name ${name} `) && / --unwrap\b/.test(l),
    );
}

const FIGCRAFT =
  process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const TOLERANCE = 5; // percent of the picture, after the wearing down
const SIZE_SLACK = 2; // pixels each way, as for the parts
// The window a desk's dialog opens in. A dialog centres on the browser's window, not on the page,
// and the designs draw it where it opens on a desk's window (trade.figcraft 30232, 50699 and 61914
// centre theirs 310 to 344 from the top), while a frame is drawn the page's whole height: a dialog
// in a frame taller than this is centred on a window this high, the page below it as drawn.
const DIALOG_WINDOW = 648;
const CHANNEL = 24; // out of 255: inspect.compare's own default
// A picture that draws little (a tablet's few words on its background) is measured against what it
// draws: below this share of the picture inked, the changes count as a share of the ink.
export const SPARSE = 20; // percent of the picture

/**
 * The share that differs, as the check counts it: of the picture, or, when the pictures draw less
 * than SPARSE of it, of what they draw (so moving a sparse screen's few parts is not lost in its
 * empty space).
 */
export function weighted(changed, ink) {
  return ink >= SPARSE ? changed : (changed * SPARSE) / Math.max(ink, 0.5);
}
const FRAMES = join(ROOT, "design/frames.json");
const CHECKS = join(ROOT, "design/frames-checks.json");
const INVENTORY = join(ROOT, "docs/stages/assets/96/screens.md");

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const OUT = outAt >= 0 ? args[outAt + 1] : join(ROOT, ".scratch/frames");
const only = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");

/**
 * The layers a screen's region draws by hand with --draw (the page a sheet is opened over): the
 * caller's places, which the structure check leaves out. Read from the region's marker line.
 */
function drawnPlaces(view) {
  const path = join(ROOT, String(view).split("#")[0]);
  if (!existsSync(path)) return new Set();
  const line = readFileSync(path, "utf8").match(/@generated by [^\n]*/)?.[0] ?? "";
  return new Set((line.match(/\s--draw\s+(\S+)/)?.[1] ?? "").split(",").filter(Boolean));
}

/** The frames to check: each with its screen, its page's box and how it is drawn. */
/**
 * The page widths a screen in design/frames.json may give (`"pageWidth": "wide"`): the three the
 * app has (docs/screen-standards.md, "Page widths"; ADR 1316), each the `--page-max` PageLayout
 * sets for it (PAGE_MAX in packages/ui page-layout.tsx), set on the frame's root as the screen's
 * page sets it in the app. Without one a page header centres to 80rem, the standard width.
 */
export const PAGE_MAX = { wide: "100%", standard: "80rem", narrow: "48rem" };

export function framesToCheck(filter = [], config = JSON.parse(readFileSync(FRAMES, "utf8"))) {
  const out = [];
  for (const f of config.frames) {
    const screen = config.screens[f.screen];
    if (!screen) throw new Error(`design/frames.json: frame ${f.id} names no screen "${f.screen}"`);
    if (screen.pageWidth !== undefined && !(screen.pageWidth in PAGE_MAX))
      throw new Error(
        `design/frames.json: screen "${f.screen}" has pageWidth "${screen.pageWidth}"; one of ${Object.keys(PAGE_MAX).join(", ")}`,
      );
    if (filter.length && !filter.includes(f.screen) && !filter.includes(String(f.id))) continue;
    const doc = readDocument(screen.file);
    let frame = null;
    try {
      frame = find(doc, String(f.id));
    } catch {
      // Not in the file: below.
    }
    // A frame the design no longer has (redrawn under another id, or removed) is a failure of its
    // own, named, so the other frames are still checked.
    if (!frame) {
      out.push({
        ...f,
        id: String(f.id),
        file: screen.file,
        view: screen.view,
        name: "(no such frame)",
        missing: `${screen.file} has no frame ${f.id}: map it to its redrawn id in design/frames.json, or remove it`,
      });
      continue;
    }
    let page;
    if (f.box) {
      // A screen the app draws part of (Today's header is the app's): compared on its own layer.
      page = find(doc, String(f.box));
    } else {
      try {
        page = pageLayer(doc, frame);
      } catch {
        // A frame drawn without a shell (a kiosk, a sheet on its own) is its own page.
        page = frame;
      }
    }
    // A sheet or dialog the frame draws over its shell reaches past the page: the frame is
    // pictured whole, in a window its size, with the page at its offset and only the page and
    // what is drawn over the shell compared (the shell is the app's). A toast is a call, said in
    // the screen as a note, and is not drawn by it.
    const overlays = page === frame ? [] : overlaysOfFrame(doc, frame);
    const over = overlays.filter((o) => DRAWN.test(o.name));
    // An open menu over the page (a row's menu) is pictured with the page; its content is the
    // structure check's to compare as the menu's own (structure.mjs).
    const menus = overlays.filter((o) => !DRAWN.test(o.name) && MENUS.test(o.name));
    const at = offsetIn(doc, page, frame);
    const windowed = over.length > 0;
    // A page whose every layer the region draws by hand (--draw: the page a sheet is opened over)
    // is the caller's: only what is drawn over it is measured.
    const places = drawnPlaces(screen.view);
    const shown = children(doc, page).filter((k) => k.visible !== false);
    const callers = windowed && shown.length > 0 && shown.every((k) => places.has(k.name));
    out.push({
      ...f,
      id: String(f.id),
      file: screen.file,
      view: screen.view,
      fixture: `${screen.fixture}#${f.state ?? "main"}`,
      box: page.id,
      // What FigCraft pictures: the page, or the whole frame when it is pictured whole.
      shot: windowed ? frame.id : page.id,
      // The parts drawn over the shell, which the structure check expects after the page's.
      over: over.map((o) => o.id),
      // What the shell's picture leaves out: the page, and every layer of the frame beside the
      // one that holds it (what is drawn over the shell, an overlay too).
      ...(windowed ? { hide: shellHides(doc, frame, page) } : {}),
      menus: menus.map((o) => o.id),
      name: frame.name,
      width: Math.round(windowed ? frame.width : page.width),
      height: Math.round(windowed ? frame.height : page.height),
      ...(windowed
        ? {
            page: {
              x: at.x,
              y: at.y,
              width: Math.round(page.width),
              height: Math.round(page.height),
            },
            areas: [
              ...(callers ? [] : [{ x: at.x, y: at.y, width: page.width, height: page.height }]),
              ...over.map((o) => ({
                ...offsetIn(doc, o, frame),
                width: o.width,
                height: o.height,
              })),
            ].map((a) => ({
              x: Math.round(a.x),
              y: Math.round(a.y),
              width: Math.round(a.width),
              height: Math.round(a.height),
            })),
          }
        : {}),
      native: platformOf(doc, frame) === "native",
      ...(screen.pageWidth ? { pageMax: PAGE_MAX[screen.pageWidth] } : {}),
      ...modesOf(doc, page, f),
    });
  }
  return out;
}

/**
 * What a shell's picture hides: the page, and the frame's layers drawn over the one holding it
 * (what is opened over the shell, an overlay too). Those drawn under it, beside it, are the
 * shell's (a website's SiteHeader).
 */
export function shellHides(doc, frame, page) {
  const holding = new Set();
  for (let n = page; n && n.id !== frame.id; n = n.parent != null ? node(doc, n.parent) : null)
    holding.add(n.id);
  const layers = children(doc, frame);
  const at = layers.findIndex((k) => holding.has(k.id));
  return [page.id, ...layers.slice(at + 1).map((k) => k.id)];
}

/** The parts drawn over a shell that the screen draws itself (open): not a toast, which is a call. */
const DRAWN = /sheet|dialog|drawer|popover|side ?panel/i;
/** A menu a frame draws open over its page. */
const MENUS = /^(DropdownMenu|ContextMenu|Menubar)$/;

/** Where a layer sits in a frame: its offsets from the layers between, added up. */
function offsetIn(doc, layer, frame) {
  let x = 0;
  let y = 0;
  for (let n = layer; n && n.id !== frame.id; n = n.parent != null ? node(doc, n.parent) : null) {
    x += n.transform?.[4] ?? 0;
    y += n.transform?.[5] ?? 0;
  }
  return { x, y };
}

/**
 * The brand and the theme a frame is drawn in: the Brand and Theme modes set on its page or the
 * nearest layer above it (design/README.md, A product's theme), unless frames.json says.
 */
function modesOf(doc, page, f) {
  // The collections are the library's: the file's own json, else each enabled library's.
  const collections = [
    ...(doc.json.variables?.collections ?? []),
    ...[...doc.libraries.values()].flatMap((l) => {
      try {
        return readDocument(relative(ROOT, l.path)).json.variables?.collections ?? [];
      } catch {
        return [];
      }
    }),
  ];
  const named = (name, layer) => {
    const c = collections.find((one) => one.name === name);
    if (!c) return null;
    for (let n = layer; n; n = n.parent ? node(doc, n.parent) : null) {
      const entry = Object.entries(n.var_modes ?? {}).find(
        ([id]) => id === c.id || id.endsWith(`:${c.id}`) || c.id.endsWith(id),
      );
      const mode = entry && c.modes?.find((m) => m.id === entry[1] || entry[1].endsWith(m.id));
      if (mode) return mode.name;
    }
    return null;
  };
  const theme = f.theme ?? (/dark/i.test(named("Theme", page) ?? "") ? "dark" : "light");
  const brand = f.brand ?? named("Brand", page) ?? "Composable OS";
  return { theme, brand };
}

/** The frames listed as drawn otherwise on purpose: {frame id: why}. */
function intended() {
  if (!existsSync(CHECKS)) return {};
  return JSON.parse(readFileSync(CHECKS, "utf8")).intended ?? {};
}

/** The page, served and opened (as the parts checks open theirs). */
export async function openHarness() {
  const { createRequire } = await import("node:module");
  const SCREENS = join(ROOT, "apps/screens");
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
      dedupe: ["react", "react-dom"],
    },
    logLevel: process.env.FRAMES_DEBUG ? "error" : "silent",
  });
  await server.listen();
  const base = `http://localhost:${server.httpServer?.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    locale: "en-AU",
    // The stories' gyms and trades are in Sydney: a fixture's times (ISO, as an operation gives
    // them) are drawn in its zone, whatever the machine's.
    timezoneId: "Australia/Sydney",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  // FRAMES_DEBUG=1 prints what the page says (a module that did not load names its error there).
  if (process.env.FRAMES_DEBUG) page.on("console", (m) => console.error(`[page] ${m.text()}`));
  // The phone's theme is fixed when its modules load: a phone frame in another brand or in the dark
  // is drawn on a page whose address names it (frames/brand.ts).
  let address = "";
  const open = async (query = address) => {
    address = query;
    await page.goto(`${base}/frames.html${query}`);
    await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
      timeout: 120000,
    });
  };
  await open();
  return {
    page,
    open,
    async render(spec) {
      // The window is the page's width, so the screen's md: classes follow the frame's width.
      const wide = Math.max(spec.width, 320);
      await page.setViewportSize({ width: wide, height: Math.max(spec.height, 400) });
      await page.mouse.move(wide - 1, 1);
      const query =
        spec.native && (spec.brand !== "Composable OS" || spec.theme === "dark")
          ? `?${new URLSearchParams({ brand: spec.brand, theme: spec.theme })}`
          : "";
      if (query !== address) await open(query);
      // A dialog centres on a desk's window (DIALOG_WINDOW), not on a frame taller than one.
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
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/**
 * The share of the picture that differs by more than CHANNEL once worn down by a pixel, weighted
 * by what the pictures draw (weighted). With areas (a frame pictured whole), only they are
 * measured: the share of their pixels.
 */
function changedPercent(design, photograph, background = "white", areas = null) {
  if (areas) {
    const { width, height } = sizeOf(photograph);
    const mask = join(OUT, "mask.png");
    execFileSync("magick", [
      "-size",
      `${width * 2}x${height * 2}`,
      "xc:black",
      "-fill",
      "white",
      ...areas.flatMap((a) => [
        "-draw",
        `rectangle ${a.x * 2},${a.y * 2} ${(a.x + a.width) * 2 - 1},${(a.y + a.height) * 2 - 1}`,
      ]),
      mask,
    ]);
    const share = Number(
      execFileSync("magick", [mask, "-format", "%[fx:mean]", "info:"], { encoding: "utf8" }).trim(),
    );
    const changed = measured(design, photograph, background, mask);
    return share > 0 ? changed / share : changed;
  }
  return weighted(
    measured(design, photograph, background, null),
    Math.max(inked(design, background, true), inked(photograph, background, false)),
  );
}

/** The share of a picture that differs from its background by more than CHANNEL. */
function inked(path, background, laid) {
  const { width, height } = sizeOf(path);
  const out = execFileSync(
    "magick",
    [
      "(",
      path,
      ...(laid ? ["-background", background, "-alpha", "remove"] : []),
      "-alpha",
      "off",
      ")",
      "(",
      "-size",
      `${width * 2}x${height * 2}`,
      `xc:${background}`,
      ")",
      "-compose",
      "difference",
      "-composite",
      "-colorspace",
      "Gray",
      "-threshold",
      `${((CHANNEL / 255) * 100).toFixed(2)}%`,
      "-format",
      "%[fx:mean*100]",
      "info:",
    ],
    { encoding: "utf8" },
  );
  return Number(out.trim());
}

function measured(design, photograph, background, mask) {
  const out = execFileSync(
    "magick",
    [
      "(",
      design,
      "-background",
      background,
      "-alpha",
      "remove",
      "-alpha",
      "off",
      ")",
      "(",
      photograph,
      "-alpha",
      "off",
      ")",
      "-compose",
      "difference",
      "-composite",
      "-colorspace",
      "Gray",
      "-threshold",
      `${((CHANNEL / 255) * 100).toFixed(2)}%`,
      "-morphology",
      "Erode",
      "Square:1",
      // Only the areas measured (white in the mask) count.
      ...(mask ? [mask, "-compose", "multiply", "-composite"] : []),
      "-format",
      "%[fx:mean*100]",
      "info:",
    ],
    { encoding: "utf8" },
  );
  return Number(out.trim());
}

/** A picture's size in CSS pixels (it is drawn at 2x). */
function sizeOf(path) {
  const [w, h] = execFileSync("magick", ["identify", "-format", "%w %h", path], {
    encoding: "utf8",
  })
    .trim()
    .split(" ")
    .map(Number);
  return { width: w / 2, height: h / 2 };
}

/** One short line for an error: no stack, no address of the page. */
function shortError(error) {
  return String(error ?? "")
    .split("\n")[0]
    .replace(/https?:\/\/localhost:\d+\/(@fs)?/g, "")
    .replaceAll(`${ROOT}/`, "")
    .slice(0, 200);
}

/**
 * The commands that picture the shell of each frame pictured whole: the frame with its page and
 * what is drawn over it unseen, then as they were. The harness lays that picture under the screen,
 * so the app's chrome a design draws behind a dialog's overlay is under the code's overlay too
 * (the shell is the app's, not the screen's: it is the design's own on both sides).
 */
export function shellCommands(frames, out = OUT) {
  return frames
    .filter((f) => f.page)
    .flatMap((f) => {
      const hidden = f.hide ?? [f.box, ...(f.over ?? []), ...(f.menus ?? [])];
      return [
        // Unseen, not hidden: a hidden layer leaves an auto layout, which would close up around it.
        { command: "node.set", params: { ids: hidden, props: { opacity: 0 } } },
        {
          command: "file.export",
          params: {
            ids: [f.shot],
            path: shellPath(f, out),
            scale: 2,
            format: "png",
            includeBoundingBox: true,
          },
        },
        { command: "edit.undo", params: {} },
      ];
    });
}

/** Where a frame's shell picture goes. */
function shellPath(f, out = OUT) {
  return join(out, "design", `${f.id}.shell.png`);
}

/** Each frame pictured whole: its shell's picture, as a data address for the harness. */
function shellPictures(frames) {
  const pictures = new Map();
  const byFile = new Map();
  for (const f of frames.filter((one) => one.page)) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }
  for (const [file, list] of byFile) {
    const script = join(OUT, "shells.json");
    writeFileSync(script, JSON.stringify(shellCommands(list)));
    execFileSync(FIGCRAFT, ["run", "--in", join(ROOT, file), script], { maxBuffer: 1 << 28 });
    for (const f of list) {
      const path = shellPath(f);
      if (existsSync(path))
        pictures.set(f.id, `data:image/png;base64,${readFileSync(path).toString("base64")}`);
    }
  }
  return pictures;
}

/** FigCraft's pictures of the pages and its comparisons, a file at a time. */
function designSide(frames, photographs) {
  const results = new Map();
  const byFile = new Map();
  for (const f of frames) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }
  for (const [file, list] of byFile) {
    for (let i = 0; i < list.length; i += 50) {
      const batch = list.slice(i, i + 50);
      const script = join(OUT, "compare.json");
      // Each step's frame and what it does: the page's picture, then the comparison when the
      // screen was drawn.
      const steps = [];
      const commands = [];
      for (const f of batch) {
        steps.push({ f, kind: "export" });
        commands.push({
          command: "file.export",
          params: {
            ids: [f.shot],
            path: join(OUT, "design", `${f.id}.png`),
            scale: 2,
            format: "png",
            includeBoundingBox: true,
          },
        });
        if (!photographs.has(f.id)) continue;
        steps.push({ f, kind: "compare" });
        commands.push({
          command: "inspect.compare",
          params: { id: f.shot, path: photographs.get(f.id), density: 2, tolerance: CHANNEL },
        });
      }
      writeFileSync(script, JSON.stringify(commands));
      const out = execFileSync(FIGCRAFT, ["run", "--in", join(ROOT, file), script], {
        maxBuffer: 1 << 28,
      }).toString();
      const lines = out
        .split("\n")
        .filter((l) => l.startsWith("{"))
        .map((l) => JSON.parse(l));
      for (const r of lines) {
        const s = steps[r.step];
        if (!s) continue;
        const got = results.get(s.f.id) ?? {};
        if (s.kind === "export") got.exported = r.ok;
        else got.compare = r.ok ? r.result : { error: r.error };
        results.set(s.f.id, got);
      }
    }
  }
  return results;
}

async function check() {
  const started = Date.now();
  const all = framesToCheck(only);
  const frames = all.filter((f) => !f.missing);
  const meant = intended();
  rmSync(join(OUT, "failed"), { recursive: true, force: true });
  for (const d of ["code", "design", "failed"]) mkdirSync(join(OUT, d), { recursive: true });
  const problems = all.filter((f) => f.missing).map((f) => ({ f, line: f.missing }));
  const measured = [];
  const photographs = new Map();
  const structures = new Map();
  const backgrounds = new Map();
  const shells = shellPictures(frames);
  const harness = await openHarness();
  try {
    for (const f of frames) {
      const spec = {
        shell: shells.get(f.id),
        view: f.view,
        fixture: f.fixture,
        width: f.width,
        height: f.height,
        page: f.page,
        pageMax: f.pageMax,
        native: f.native,
        theme: f.theme,
        brand: f.brand,
      };
      const draw = () =>
        harness.render(spec).catch((error) => ({ ok: false, error: String(error) }));
      let result = await draw();
      // Vite finds a dependency it had not bundled the first time a module needs it, bundles it and
      // reloads the page, which can leave two Reacts on it: a fresh page draws it once more.
      if (!result.ok) {
        await harness.open();
        result = await draw();
      }
      if (!result.ok) {
        problems.push({ f, line: `not drawn: ${shortError(result.error)}` });
        continue;
      }
      const path = join(OUT, "code", `${f.id}.png`);
      // A dialog or sheet focuses its first field as it opens; a design draws none focused.
      await harness.page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        getSelection()?.removeAllRanges();
      });
      await harness.page
        .locator("#frame")
        .screenshot({ path, animations: "disabled", caret: "hide", timeout: 15000 });
      photographs.set(f.id, path);
      structures.set(f.id, await harness.page.evaluate(collect));
      // What the page is drawn on (the theme's background), as rgb: the design's page box leaves
      // the shell's background out, so its picture is laid on the same.
      backgrounds.set(
        f.id,
        await harness.page.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const pen = canvas.getContext("2d");
          if (!pen) return "white";
          pen.fillStyle = getComputedStyle(document.body).backgroundColor;
          pen.fillRect(0, 0, 1, 1);
          const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
          return `rgb(${r},${g},${b})`;
        }),
      );
    }
  } finally {
    await harness.close();
  }
  const design = designSide(frames, photographs);
  // The structure check (structure.mjs): the page's parts, icons and words, against what was drawn.
  for (const f of frames) {
    if (!structures.has(f.id)) continue;
    const doc = readDocument(f.file);
    // The page's, then each part drawn over its shell (a sheet: the screen's last, in a portal).
    const drawn = drawnPlaces(f.view);
    const wants = [f.box, ...(f.over ?? [])].map((id, i) =>
      expected(doc, node(doc, Number(id)), { placed: i > 0, unwrap: unwraps(f.view), drawn }),
    );
    for (const id of f.menus ?? []) {
      const menu = expected(doc, node(doc, Number(id)), { placed: true, drawn });
      wants.push({ parts: menu.parts.map((p) => ({ ...p, menu: true })), texts: menu.texts });
    }
    const axes = new Map();
    for (const w of wants)
      for (const [k, v] of w.axes ?? []) axes.set(k, new Set([...(axes.get(k) ?? []), ...v]));
    const want = {
      parts: wants.flatMap((w) => w.parts),
      texts: wants.flatMap((w) => w.texts),
      axes,
    };
    const found = structures.get(f.id);
    // What each side holds, beside the pictures, for reading a failure.
    writeFileSync(
      join(OUT, "code", `${f.id}.structure.json`),
      JSON.stringify({ want, found }, null, 1),
    );
    const lines = compare(want, found);
    if (lines.length) problems.push({ f, line: `structure: ${lines.join("; ")}` });
  }
  let passed = 0;
  let worst = 0;
  for (const f of frames) {
    if (!photographs.has(f.id)) continue;
    const d = design.get(f.id) ?? {};
    const designPath = join(OUT, "design", `${f.id}.png`);
    if (!d.exported || !existsSync(designPath)) {
      problems.push({ f, line: "FigCraft drew no picture of its page" });
      continue;
    }
    const code = sizeOf(photographs.get(f.id));
    const drawn = sizeOf(designPath);
    const sizeOff =
      Math.abs(code.width - drawn.width) > SIZE_SLACK ||
      Math.abs(code.height - drawn.height) > SIZE_SLACK;
    const changed = sizeOff
      ? 100
      : changedPercent(designPath, photographs.get(f.id), backgrounds.get(f.id), f.areas);
    if (!sizeOff) {
      measured.push(`${label(f)}: ${changed.toFixed(1)}%`);
      worst = Math.max(worst, changed);
    }
    if (sizeOff || changed > TOLERANCE) {
      const what = sizeOff
        ? `size ${drawn.width}×${drawn.height} in design, ${code.width}×${code.height} in code`
        : `${changed.toFixed(1)}% differs`;
      const layers = (d.compare?.differences ?? [])
        .slice(0, 3)
        .map((x) => `${x.name} (${x.kind})`)
        .join(", ");
      const name = `${f.screen}-${f.id}`;
      copyFileSync(photographs.get(f.id), join(OUT, "failed", `${name}.png`));
      copyFileSync(designPath, join(OUT, "failed", `${name}.design.png`));
      problems.push({ f, line: `${what}${layers ? `; ${layers}` : ""}` });
    } else passed++;
  }
  // A frame passes when both checks do.
  const failing = new Set(problems.map((p) => p.f.id));
  passed = frames.filter((f) => photographs.has(f.id) && !failing.has(f.id)).length;
  const lines = problems.map((p) => ({ line: `${label(p.f)}: ${p.line}`, why: meant[p.f.id] }));
  const failed = lines
    .filter((l) => !l.why)
    .map((l) => l.line)
    .sort();
  const apart = lines.length - failed.length;
  if (args.includes("--numbers")) console.log(`${measured.sort().join("\n")}\n`);
  for (const l of failed) console.log(l);
  console.log(
    `\n${passed} of ${all.length} frames match (worst ${worst.toFixed(1)}%), ${failed.length} fail` +
      (apart ? `, ${apart} drawn otherwise as meant (design/frames-checks.json)` : "") +
      ` (${((Date.now() - started) / 1000).toFixed(0)}s). Pictures of the failures: ${join(OUT, "failed")}`,
  );
  process.exit(failed.length ? 1 : 0);
}

const label = (f) => `${f.screen} ${f.id} ${f.name}`;

/** The faults of a frame's page, by kind ("none", or "word-mismatch 3, drawing 1"), and their count. */
function faultsOfPage(file, id, literal) {
  let r;
  try {
    r = generate({ file, id, page: true, literal, words: "#/words" }, { format: false });
  } catch {
    // A frame with no shell is its own page.
    r = generate({ file, id, literal, words: "#/words" }, { format: false });
  }
  const byKind = {};
  for (const f of r.faults) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
  const text = Object.entries(byKind)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ${n}`)
    .join(", ");
  return { text: text || "none", count: r.faults.length, byKind };
}

/** Rewrites the inventory's frame columns: each frame's size and its page's faults. */
function inventory() {
  const text = readFileSync(INVENTORY, "utf8");
  const files = { trade: "design/apps/trade.figcraft", gym: "design/apps/gym.figcraft" };
  let file = null;
  let refusedLiteral = 0;
  let refusedKeys = 0;
  const kinds = {};
  const out = text.split("\n").map((line) => {
    const section = line.match(/^Tradies|^Gym/);
    if (section) file = section[0] === "Tradies" ? files.trade : files.gym;
    const row = line.match(/^\| (.+?) \| (\d+) \| (\d+×\d+) \| (.+?) \| (.+?) \| (.+?) \|$/);
    if (!row || !file) return line;
    const [, name, id, , builds] = row;
    const doc = readDocument(file);
    const frame = find(doc, id);
    const literal = faultsOfPage(file, id, true);
    const keys = faultsOfPage(file, id, false);
    if (literal.count) refusedLiteral++;
    if (keys.count) refusedKeys++;
    for (const [k, n] of Object.entries(literal.byKind)) kinds[k] = (kinds[k] ?? 0) + n;
    return `| ${name} | ${id} | ${Math.round(frame.width)}×${Math.round(frame.height)} | ${builds} | ${literal.text} | ${keys.count} |`;
  });
  let next = out.join("\n");
  next = next
    .replace(
      /^\| Refused with `--literal` \| \d+ \| \|$/m,
      `| Refused with \`--literal\` | ${refusedLiteral} | |`,
    )
    .replace(
      /^\| Refused without \(`text-not-key` too\) \| \d+ \| \|$/m,
      `| Refused without (\`text-not-key\` too) | ${refusedKeys} | |`,
    )
    .replace(
      /^Faults with `--literal` across the chosen frames: .*$/m,
      `Faults with \`--literal\` across the chosen frames' pages: ${
        Object.entries(kinds)
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => `${k} ${n}`)
          .join(", ") || "none"
      }.`,
    );
  writeFileSync(INVENTORY, next);
  console.log(
    `${INVENTORY.replace(`${ROOT}/`, "")}: ${refusedLiteral} frames' pages refused with --literal, ${refusedKeys} without`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (args.includes("--inventory")) inventory();
  else await check();
}
