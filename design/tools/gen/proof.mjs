#!/usr/bin/env node
// The generator's proof: each generated part drawn in Chromium (apps/screens/gen-proof.html) at
// its design's width with the design's sample values, photographed at 2x, and compared with the
// design by FigCraft (inspect.compare). Prints each variant's changedPercent.
//
//   node design/tools/gen/proof.mjs [--keep <dir>]
//
// Needs the install (Vite and Playwright's Chromium) and FigCraft.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, camel, createContext } from "./core.mjs";
import { children, find, parseVariant, ROOT, readDocument } from "./read.mjs";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const SCREENS = join(ROOT, "apps/screens");

/** What is proved: a part's module, export and design, and the variants drawn. */
export const TARGETS = [
  { module: "visit-chip", name: "VisitChip", file: "design/library.figcraft", id: "14826" },
  { module: "list-and-item", name: "ListAndItem", file: "design/library.figcraft", id: "14963" },
  { module: "party-card", name: "PartyCard", file: "design/library.figcraft", id: "13726" },
  {
    module: "native-stock-row",
    name: "StockRow",
    file: "design/library.figcraft",
    id: "17010",
    native: true,
  },
];

/** The props a variant is drawn with: its variant values, and each property's value in the design. */
export function propsFor(doc, set, variant) {
  const props = {};
  for (const [axis, value] of Object.entries(parseVariant(variant.name))) {
    if (axis === "breakpoint" || value === "hover" || value === "focus") continue;
    props[camel(axis)] = value;
  }
  for (const [name, def] of Object.entries(variant.props ?? set.props ?? {})) {
    if (def.type === "text" || def.type === "boolean") props[camel(name)] = def.default;
  }
  // A text property shows what the variant's own layer says; a slot, its placeholder, styled as drawn.
  const ctx = createContext(doc, { platform: "web" });
  ctx.mode = "screen";
  const walk = (n) => {
    for (const k of children(doc, n)) {
      if (k.type === "text" && k.prop_refs?.characters)
        props[camel(k.prop_refs.characters)] = k.characters;
      if (k.prop_refs?.slot) {
        const text = children(doc, k).find((c) => c.type === "text" && c.visible !== false);
        if (text) {
          const el = build(ctx, text, { parentLayout: k.layout });
          props[camel(k.prop_refs.slot)] = {
            $text: text.characters,
            className: el?.tokens.join(" ") ?? "",
          };
        }
      } else if (k.type !== "instance") walk(k);
    }
  };
  walk(variant);
  return props;
}

function figcraft(file, commands, scratch) {
  const script = join(scratch, "script.json");
  writeFileSync(script, JSON.stringify({ commands }));
  const out = execFileSync(CLI, ["run", "--in", join(ROOT, file), script], {
    maxBuffer: 1 << 30,
  }).toString();
  return out
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
}

async function main() {
  const keep = process.argv.includes("--keep")
    ? process.argv[process.argv.indexOf("--keep") + 1]
    : null;
  const scratch = keep ?? mkdtempSync(join(tmpdir(), "gen-proof-"));
  const require = createRequire(join(SCREENS, "package.json"));
  const { createServer } = await import(require.resolve("vite"));
  const playwright = await import(require.resolve("@playwright/test"));
  const chromium = playwright.chromium ?? playwright.default.chromium;
  const server = await createServer({
    configFile: join(SCREENS, "vite.config.ts"),
    root: SCREENS,
    logLevel: "silent",
    server: { port: 0, hmr: false },
  });
  await server.listen();
  const base = `http://localhost:${server.httpServer.address().port}`;
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1200 },
    deviceScaleFactor: 2,
    locale: "en-AU",
  });
  const rows = [];
  try {
    for (const t of TARGETS) {
      const doc = readDocument(t.file);
      const set = find(doc, t.id);
      const variants = set.type === "componentSet" ? children(doc, set) : [set];
      for (const v of variants) {
        const values = parseVariant(v.name);
        if (values.state === "hover" || values.state === "focus") continue;
        const props = propsFor(doc, set, v);
        const url = `${base}/gen-proof.html?part=${t.module}%23${t.name}&width=${Math.round(v.width)}&props=${encodeURIComponent(JSON.stringify(props))}`;
        await page.goto(url);
        await page.waitForFunction(
          () => document.body.dataset.ready === "1" || document.body.dataset.error,
          null,
          { timeout: 60000 },
        );
        const error = await page.evaluate(() => document.body.dataset.error);
        if (error) throw new Error(`${t.name} ${v.name}: ${error}`);
        const path = join(scratch, `${t.name}-${v.id}.png`);
        const box = await page.locator("#frame").boundingBox();
        if (!box || box.height < 1) {
          rows.push({
            part: t.name,
            variant: v.name,
            id: v.id,
            changedPercent: null,
            note: "draws nothing",
          });
          console.log(
            `${t.name.padEnd(12)} ${v.name.padEnd(40)}  draws nothing (design ${Math.round(v.width)}x${Math.round(v.height)})`,
          );
          continue;
        }
        await page.locator("#frame").screenshot({ path });
        const [result] = figcraft(
          t.file,
          [{ command: "inspect.compare", params: { id: v.id, path } }],
          scratch,
        );
        if (result.error) throw new Error(`${t.name} ${v.name}: ${result.error}`);
        const r = result.result;
        rows.push({
          part: t.name,
          variant: v.name || "(one)",
          id: v.id,
          changedPercent: r.changedPercent,
          sameSize: r.capture?.sameSize,
          top: (r.differences ?? []).slice(0, 3).map((d) => `${d.name} ${d.kind} ${d.percent}%`),
        });
        console.log(
          `${t.name.padEnd(12)} ${(v.name || "(one)").padEnd(40)} ${String(r.changedPercent).padStart(6)}%  ${r.capture?.sameSize ? "" : `size ${r.capture?.cssWidth}x${r.capture?.cssHeight} vs ${Math.round(v.width)}x${Math.round(v.height)}`}`,
        );
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (keep) writeFileSync(join(scratch, "proof.json"), JSON.stringify(rows, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
