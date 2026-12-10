#!/usr/bin/env node
// Fails when a product's pictures do not match its screens (design/README.md, Rules: "Its agreed
// frames are exported beside it"): a screen with no picture, a picture left for a screen that is
// gone, and, with `--stale`, a picture that no longer shows its screen. A reviewer, an issue and
// the docs read the pictures, not the file, so a missing or stale one hides the design.
//
// Where the pictures are, read from the files (apps/<product>/README.md): each page has a folder
// under design/apps/<product>/, and each screen's picture is
// `<folder>/<prefix>-<screen name in kebab case>.png`, where the prefix belongs to the screen's
// outermost section (Tradies: the flow, "work-orders", "crew-my-day"; Gym: the side, "staff",
// "app"; none for Gym's Programs and the door's tablet). The folder and each section's prefix are
// learnt from the pictures that are there. An option the owner did not pick has no picture
// (apps/<product>/OPTIONS.md, "not kept"), and needs none.
//
// Without `--stale` it reads document.json and the folders, needs no FigCraft and runs in `pnpm
// lint`. With `--stale` (design/check.mjs) it also renders every screen with FigCraft at the
// picture's scale and compares the two: a picture that differs is stale. The renders are the same
// from run to run, so a difference is a change, not noise.
//   node design/tools/pictures.mjs [--stale] [file ...]   (default: each product's file)
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { promisify } from "node:util";
import { figcraft, filesFrom, load, productOf, report } from "./doc.mjs";

const run = promisify(execFile);
const stale = process.argv.includes("--stale");
// The older files, one for each flow, kept until the owner removes them (design/check.mjs).
const RETIRED = /^(trade\/(staff|mobile)|gym\/(staff|member))$/;
// A picture differs from its screen when more than this share of its pixels differ by more than
// 2%: below it is a pixel or two of edge.
const STALE_SHARE = 0.0001;

// The two ways the files turn a name into a file name: "client's" is "client-s" in one and
// "clients" in the other.
const kebab = (name, apostrophe) =>
  name
    .toLowerCase()
    .replace(/['’]/g, apostrophe)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const slugs = (name) => [...new Set([kebab(name, "-"), kebab(name, "")])];

/** Options the owner did not pick, from OPTIONS.md: "page|section|letter". */
function notKept(folder) {
  const path = join(folder, "OPTIONS.md");
  if (!existsSync(path)) return new Set();
  const out = new Set();
  let place = null;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const heading = /^#+ .*\(page ([^,]+), section "([^"]+)"\)/.exec(line);
    if (heading) place = `${heading[1]}|${heading[2]}`;
    const row = /^\| ([A-Z])\b[^|]*\|.*\| not kept \|\s*$/.exec(line);
    if (row && place) out.add(`${place}|${row[1]}`);
  }
  return out;
}

async function lint(file) {
  const product = productOf(file);
  const design = load(file);
  const folder = join(dirname(file), product);
  const label = (path) => relative(process.cwd(), path);
  const dirs = readdirSync(folder).filter(
    (name) => statSync(join(folder, name)).isDirectory() && !RETIRED.test(`${product}/${name}`),
  );
  const pictures = new Map(
    dirs.map((dir) => [
      dir,
      new Set(readdirSync(join(folder, dir)).filter((name) => name.endsWith(".png"))),
    ]),
  );
  const skip = notKept(folder);
  const screens = design
    .screens({ skipPages: ["Cover", "Components"] })
    .filter((screen) => screen.node.type === "frame")
    .map((screen) => ({ ...screen, top: screen.sections[0] ?? "" }));
  const ends = (picture, slug) => picture === `${slug}.png` || picture.endsWith(`-${slug}.png`);
  // Learn each page's folder and each section's prefix from the pictures there.
  const folderOf = new Map();
  const prefixOf = new Map();
  for (const page of new Set(screens.map((screen) => screen.page))) {
    const on = screens.filter((screen) => screen.page === page);
    let best = null;
    let most = 0;
    for (const dir of dirs) {
      const found = on.filter((screen) =>
        slugs(screen.name).some((slug) =>
          [...pictures.get(dir)].some((picture) => ends(picture, slug)),
        ),
      ).length;
      if (found > most) [best, most] = [dir, found];
    }
    folderOf.set(page, best ?? kebab(page, ""));
    for (const top of new Set(on.map((screen) => screen.top))) {
      const votes = new Map();
      for (const screen of on.filter((screen) => screen.top === top))
        for (const slug of slugs(screen.name))
          for (const picture of pictures.get(best) ?? []) {
            if (!ends(picture, slug)) continue;
            const prefix =
              picture === `${slug}.png` ? "" : picture.slice(0, -`-${slug}.png`.length);
            votes.set(prefix, (votes.get(prefix) ?? 0) + 1);
          }
      const [prefix] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [kebab(top, "")];
      prefixOf.set(`${page}|${top}`, prefix);
    }
  }
  const problems = [];
  const claimed = new Set();
  const expected = [];
  for (const screen of screens) {
    const option = /^([A-Z]) · /.exec(screen.name)?.[1];
    if (option && skip.has(`${screen.page}|${screen.top}|${option}`)) continue;
    const dir = folderOf.get(screen.page);
    const prefix = prefixOf.get(`${screen.page}|${screen.top}`);
    const names = slugs(screen.name).map((slug) =>
      prefix ? `${prefix}-${slug}.png` : `${slug}.png`,
    );
    const found = names.find((name) => pictures.get(dir)?.has(name));
    if (found) {
      claimed.add(`${dir}/${found}`);
      expected.push({ screen, path: join(folder, dir, found) });
    } else
      problems.push(
        `${design.label}, page "${screen.page}", "${screen.name}": no picture (${label(join(folder, dir, names[0]))})`,
      );
  }
  for (const dir of new Set(folderOf.values()))
    for (const picture of pictures.get(dir) ?? [])
      if (!claimed.has(`${dir}/${picture}`))
        problems.push(
          `${label(join(folder, dir, picture))}: no screen in ${design.label} has this picture`,
        );
  if (stale) problems.push(...(await staleOnes(design, expected)));
  return problems;
}

/** Pictures that differ from a fresh render of their screen. */
async function staleOnes(design, expected) {
  const out = mkdtempSync(join(tmpdir(), "pictures-"));
  const problems = [];
  const byPage = new Map();
  for (const item of expected)
    byPage.set(item.screen.pageId, [...(byPage.get(item.screen.pageId) ?? []), item]);
  for (const [pageId, items] of byPage) {
    const steps = [{ command: "page.select", params: { id: pageId } }];
    for (const item of items) {
      const width = await pixelWidth(item.path);
      item.render = join(out, `${item.screen.id}.png`);
      const scale = Math.max(1, Math.round(width / item.screen.node.width));
      steps.push({
        command: "file.export",
        params: { ids: [String(item.screen.id)], format: "png", scale, path: item.render },
      });
    }
    figcraft(design.file, steps);
  }
  const queue = [...expected];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const result = await run("magick", [
        "compare",
        "-metric",
        "AE",
        "-fuzz",
        "2%",
        item.path,
        item.render,
        "null:",
      ]).catch((error) => error);
      const text = `${result.stdout ?? ""}${result.stderr ?? ""}`;
      const share = Number(/\(([\d.e+-]+)\)/.exec(text)?.[1] ?? Number.NaN);
      const where = `${relative(process.cwd(), item.path)} ("${item.screen.name}")`;
      if (Number.isNaN(share))
        problems.push(
          /size/i.test(text)
            ? `${where}: stale, the screen is another size now`
            : `${where}: could not be compared (${text.trim().slice(0, 120)})`,
        );
      else if (share > STALE_SHARE)
        problems.push(
          `${where}: stale, ${(share * 100).toFixed(2)}% of it differs from the screen`,
        );
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return problems.sort();
}

async function pixelWidth(path) {
  const { stdout } = await run("magick", ["identify", "-format", "%w", path]);
  return Number(stdout);
}

const files = filesFrom(process.argv.slice(2)).filter((file) => productOf(file));
const problems = [];
for (const file of files) problems.push(...(await lint(file)));
report(problems, {
  what: (n) => `picture${n === 1 ? "" : "s"} missing, left over${stale ? " or stale" : ""}`,
  fix: 'export each screen with file.export {ids, format: "png", scale: 2, path} under the name its section\'s pictures use, and delete a picture whose screen is gone.',
  clean: `Every screen has its picture in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
