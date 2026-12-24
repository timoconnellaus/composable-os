#!/usr/bin/env node
// Every screen in design/mockups.json, drawn by its own code and read for four things a person
// would otherwise have to catch:
//
//   contrast  text too close in colour to what is behind it, in light and in dark (axe-core,
//             WCAG 1.4.3: 4.5 to 1, or 3 for large text)
//   targets   on a phone's screen, a control a finger cannot hit 44 by 44 of (design/README.md)
//   text      words cut off, or run out of the box or the screen they are on
//   unfilled  "undefined" and the like, drawn or only read out by a screen reader
//
//   node design/tools/screens-check.mjs                    every screen
//   node design/tools/screens-check.mjs library-phone …    these screens', folders' or entries'
//   --all       lists the known faults too, screen by screen
//   --update    takes fixed faults off design/known-faults.json (known-faults.mjs says how)
//
// What it cannot see: a screen or state with no entry in design/mockups.json, what is below the
// picture of a long page, text over a picture or under something else (axe cannot decide; the run
// counts it), whether the right field of a row is the one that ends in "…" (U48), and a phone's own
// drawing: its screens are drawn through react-native-web. screen-readings.mjs says how each is read.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { openScreens, ROOT } from "./harness.mjs";
import { compare, count, lowered, readKnown, total, writeKnown } from "./known-faults.mjs";
import { prepare, readContrast, readTargets, readText, readUnfilled } from "./screen-readings.mjs";
import { readScreens, specOf, wanted } from "./screens.mjs";

const TARGET = 44;
/** The widest phone drawn: anything wider is used with a pointer too. */
const PHONE = 440;
const CHECKS = {
  "contrast, light": "Text hard to read in light",
  "contrast, dark": "Text hard to read in dark",
  targets: `Smaller than ${TARGET} by ${TARGET} on a phone`,
  text: "Text cut off or out of its box",
  unfilled: "Written or read out with nothing filled in",
};

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const update = args.includes("--update");
const started = Date.now();
const axe = readFileSync(
  createRequire(join(ROOT, "apps/screens/package.json")).resolve("axe-core/axe.min.js"),
  "utf8",
);

const list = readScreens();
const screens = wanted(list, only).map((m) => ({
  name: `${m.folder}/${m.name}`,
  where: m.view,
  spec: specOf(m, list.shells),
}));
if (!screens.length) {
  console.error(`design/mockups.json has nothing called ${only.join(", ")}`);
  process.exit(1);
}
if (update && only.length) {
  console.error("--update reads every screen: name none");
  process.exit(1);
}

const drawings = Object.fromEntries(Object.keys(CHECKS).map((check) => [check, []]));
const failed = [];
const read = { texts: 0, undecided: 0 };

// A screen listed in light and in dark is drawn once in each, not twice in the dark.
const looks = ({ theme, ...spec }) => JSON.stringify(spec);
const inDark = new Set(screens.filter((s) => s.spec.theme === "dark").map((s) => looks(s.spec)));
const inLight = new Set(screens.filter((s) => s.spec.theme === "light").map((s) => looks(s.spec)));

async function check({ name, where, spec }, screen) {
  const { page } = screen;
  const note = (what, findings) => drawings[what].push({ name, where, findings });
  const draw = async (as) => {
    const result = await screen.draw(as);
    if (!result.ok) failed.push(`${name}: ${String(result.error).split("\n")[0]}`);
    // The page is a new one after a phone screen in another brand or in the dark.
    else if (!(await page.evaluate(() => Boolean(window.axe)))) {
      await page.addScriptTag({ content: axe });
      await page.evaluate(prepare);
    }
    return result.ok;
  };
  const contrast = async (theme) => {
    const { found, read: n, undecided } = await page.evaluate(readContrast);
    read.texts += n;
    read.undecided += undecided;
    note(`contrast, ${theme}`, found);
    if (n + undecided === 0) failed.push(`${name}: there is nothing written on it`);
  };
  if (!(await draw(spec))) return;
  // What is cut off, too small or not filled in is so in both themes: read once.
  if (spec.theme === "light" || !inLight.has(looks(spec))) {
    const cut = await page.evaluate(readText);
    // Apart from a desk's: a place counts its worst drawing, and one width's would hide the other's.
    if (spec.width <= PHONE) for (const at of cut) at.fault += ", on a phone";
    note("text", cut);
    note("unfilled", await page.evaluate(readUnfilled));
    if (spec.width <= PHONE) note("targets", await page.evaluate(readTargets, TARGET));
  }
  await contrast(spec.theme);
  if (spec.theme === "dark" || inDark.has(looks(spec))) return;
  // A phone's theme is set as its page loads, and a toast's as it is raised: drawn again.
  if (spec.native || spec.toast) {
    if (!(await draw({ ...spec, theme: "dark" }))) return;
  } else
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      document.documentElement.dataset.theme = "Dark";
    });
  await contrast("dark");
}

// Phone screens on a page that is touched (the parts are larger under a coarse pointer), the rest
// on one with a mouse; and by brand and theme, which reload the page of a native screen.
const reload = ({ spec }) => `${spec.native} ${spec.brand} ${spec.theme}`;
screens.sort((a, b) => reload(a).localeCompare(reload(b)));
const phones = screens.filter((s) => s.spec.width <= PHONE);
const desks = screens.filter((s) => s.spec.width > PHONE);
const harness = await openScreens({ scale: 1 });
try {
  const work = async (queue, screen) => {
    for (let next = queue.shift(); next; next = queue.shift()) await check(next, screen);
  };
  const pages = Math.min(4, availableParallelism());
  await Promise.all(
    Array.from({ length: pages }, async (_, i) => {
      if (phones.length) await work(phones, await harness.another({ hasTouch: true }));
      if (desks.length) await work(desks, i ? await harness.another() : harness);
    }),
  );
} finally {
  await harness.close();
}

const known = readKnown();
const drawn = new Set([...list.mockups.map((m) => m.view), "the staff shell", "a toast"]);
const problems = failed.map((line) => `not drawn: ${line}`);
for (const [what, title] of Object.entries(CHECKS)) {
  const found = count(drawings[what]);
  const was = known[what];
  if (update && !failed.length) known[what] = was ? lowered(found, was, drawn) : found;
  const { more, fewer } = compare(found, known[what] ?? {}, { whole: !only.length });
  /** The drawing a fault shows most in, and what is written on what has it. */
  const seen = ({ where, fault }) => {
    const shows = drawings[what]
      .map((d) => ({
        name: d.name,
        on: d.findings.filter((f) => (f.shared ?? d.where) === where && f.fault === fault),
      }))
      .sort((a, b) => b.on.length - a.on.length || a.name.localeCompare(b.name))[0];
    const names = [...new Set(shows.on.map((f) => `"${f.name}"`))].slice(0, 5).join(", ");
    return `${shows.name}: ${fault}${shows.on[0].detail ? ` (${shows.on[0].detail})` : ""}: ${names} [${where}]`;
  };
  for (const at of more)
    problems.push(
      `${title}: ${seen(at)}${at.was ? `: ${at.now} different ones, ${at.was} known before` : ""}`,
    );
  for (const { where, fault, now, was: n } of fewer)
    problems.push(
      `Fixed: ${title}: ${fault} [${where}]: ${now} now, ${n} on the list. Run node design/tools/screens-check.mjs --update, so it cannot come back`,
    );
  if (args.includes("--all"))
    for (const at of compare(found, {}).more) console.log(`${title}: ${at.now} × ${seen(at)}`);
}
if (update && !failed.length) writeKnown(known);

const seconds = ((Date.now() - started) / 1000).toFixed(0);
for (const line of problems) console.error(line);
console.log(
  `${screens.length} screens read (${seconds}s); known faults still to fix: ${Object.keys(CHECKS)
    .map((what) => `${what} ${total(known[what])}`)
    .join("; ")}. ${read.undecided} of ${read.texts + read.undecided} texts axe could not decide.`,
);
if (problems.length) {
  console.error(`\n${problems.length} not as design/known-faults.json has them.`);
  process.exitCode = 1;
}
