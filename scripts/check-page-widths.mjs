#!/usr/bin/env node
// A page has one of three widths, by its kind (docs/screen-standards.md, "Page widths"; ADR 1316):
// wide, standard or narrow, named once and applied by the page frame (PageLayout in packages/ui).
// This check, run by `pnpm lint`, reads every .tsx of the web blocks (blocks/, packs/<id>/blocks/)
// and of the app (apps/app/src) and refuses a page width written by hand:
//
// - "centred width": a class string with `mx-auto` and a `max-w-*` of its own (a column centred
//   at a width the page did not give it). A page outside the frame takes `pageWidthClass(width)`;
// - "page max": `--page-max` set by hand. The frame sets it from the page's width;
// - "width prop": a `width` given to the app's PageLayout. A page's width is its route's
//   (`staticData: { pageWidth }`), so the page and its loading page cannot disagree;
// - "no route width": a route under apps/app/src/routes/_app that draws a page and declares no
//   `pageWidth`.
//
//   node scripts/check-page-widths.mjs            fails on a hand-written page width
//   node scripts/check-page-widths.mjs --update   records fewer in the baseline, never more
//
// Three things may hold one:
// - the shared parts themselves (packages/ui, and blocks/ui-* written from it);
// - ALLOW below: the few places that are not a page of the app, each with its reason;
// - scripts/page-widths-baseline.json: what was hand-written when the check began, file by file.
//   It only shrinks: a file with more than its line fails, and so does a file with fewer until
//   --update takes the line down, so a removed width never comes back.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** What may not be hand-written, and what to do instead. */
export const KINDS = {
  "centred width":
    'take the page\'s width from the frame: PageLayout for a page in the shell (its route says staticData: { pageWidth }), pageWidthClass("wide" | "standard" | "narrow") from @composable-os/ui/components/page-layout for a page outside it',
  "page max":
    "the page frame sets --page-max from the page's width: a pack's screen names its width in the pack's manifest (screens.<key>.width), a route in its staticData",
  "width prop":
    "the page's width is its route's: write staticData: { pageWidth } on the route and give PageLayout none",
  "no route width":
    'say the page\'s width on the route: staticData: { pageWidth: "wide" | "standard" | "narrow" } (docs/screen-standards.md, Page widths)',
};

/**
 * Hand-written on purpose, with why. `file` is from the repository root; `kind` a key of KINDS.
 * An entry allows every such width in the file, so keep the reason true of each.
 * @type {{ file: string, kind: keyof typeof KINDS, why: string }[]}
 */
export const ALLOW = [
  {
    file: "packs/programs/blocks/programs-builder/palette-box.tsx",
    kind: "centred width",
    why: "the Add box is a palette over the page (a command box), not a page: it has the width of what is typed in it",
  },
  {
    file: "apps/app/src/routes/_app/s.$pack.$screen.tsx",
    kind: "width prop",
    why: "one route draws every pack's screens: the width is the screen's own, from its pack's manifest",
  },
  {
    file: "apps/app/src/routes/_app/s.$pack.$screen.tsx",
    kind: "no route width",
    why: "the same: the screen's manifest says the width, not the route",
  },
  {
    file: "apps/app/src/components/page-pending.tsx",
    kind: "width prop",
    why: "the loading page of a pack's screen takes the screen's width, which no route declares",
  },
  // A customer's site is not the signed-in app: a block of one is copied into the client's own
  // site, whose layout sets the page (ADR 0403), and holds its own reading column until then.
  ...[
    "blocks/web-account/account.tsx",
    "packs/content/blocks/content-post/post-page.tsx",
    "packs/forms/blocks/forms-form/form.tsx",
    "packs/knowledge/blocks/knowledge-help-centre/help-centre.tsx",
    "packs/knowledge/blocks/knowledge-help-page/help-page.tsx",
  ].map((file) => ({
    file,
    kind: /** @type {const} */ ("centred width"),
    why: "a block of a customer's site, copied into the client's own site: its column is the site's, not a page of the app",
  })),
];

/** `mx-auto`, under any variant (`sm:mx-auto`). */
const CENTRED = /(^|[\s:])mx-auto(\s|$)/;
/** A `max-w-*` that caps a column: not `max-w-full`, `max-w-none` or one that reads the page's. */
const CAPPED = /(?:^|[\s:])max-w-(?!full(?:\s|$)|none(?:\s|$))(\S+)/g;

/** Whether a class string centres a column at a width of its own. */
export function centredWidth(classes) {
  if (!CENTRED.test(classes)) return false;
  for (const match of classes.matchAll(CAPPED)) {
    if (!match[1].includes("--page-max")) return true;
  }
  return false;
}

/** The hand-written page widths of one file's text: `{ line, kind }`. */
export function handWritten(source, fileName = "screen.tsx", { route = false } = {}) {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = [];
  const lineOf = (node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  let routeAt = null;
  let drawsPage = false;
  let saysWidth = false;
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      if (centredWidth(node.text)) found.push({ line: lineOf(node), kind: "centred width" });
      // A property named "--page-max" (a style object) or the words of one in a style string.
      if (/^--page-max$|--page-max\s*:/.test(node.text))
        found.push({ line: lineOf(node), kind: "page max" });
    }
    const element = ts.isJsxElement(node)
      ? node.openingElement
      : ts.isJsxSelfClosingElement(node)
        ? node
        : null;
    if (
      element &&
      element.tagName.getText(file) === "PageLayout" &&
      element.attributes.properties.some(
        (a) => ts.isJsxAttribute(a) && a.name.getText(file) === "width",
      )
    )
      found.push({ line: lineOf(element), kind: "width prop" });
    if (
      ts.isCallExpression(node) &&
      ts.isCallExpression(node.expression) &&
      node.expression.expression.getText(file) === "createFileRoute"
    ) {
      routeAt = lineOf(node);
      const options = node.arguments[0];
      if (options && ts.isObjectLiteralExpression(options)) {
        for (const property of options.properties) {
          const name = property.name?.getText(file);
          if (name === "component") drawsPage = true;
          if (name === "staticData" && /\bpageWidth\b/.test(property.getText(file)))
            saysWidth = true;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (route && routeAt !== null && drawsPage && !saysWidth)
    found.push({ line: routeAt, kind: "no route width" });
  return found;
}

function tsxFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsxFiles(path));
    else if (entry.name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

/** Every .tsx the rule holds: the web blocks that are not the base layer, and the app. */
export function screenFiles(root) {
  const out = [];
  const blocks = (parent) => {
    if (!existsSync(parent)) return;
    for (const name of readdirSync(parent)) {
      const dir = join(parent, name);
      const json = join(dir, "block.json");
      if (!statSync(dir).isDirectory() || !existsSync(json)) continue;
      // The base layer is the shared parts themselves.
      if (name.startsWith("ui-")) continue;
      if (JSON.parse(readFileSync(json, "utf8")).skin === "web") out.push(...tsxFiles(dir));
    }
  };
  blocks(join(root, "blocks"));
  if (existsSync(join(root, "packs"))) {
    for (const pack of readdirSync(join(root, "packs")))
      blocks(join(root, "packs", pack, "blocks"));
  }
  if (existsSync(join(root, "apps/app/src"))) out.push(...tsxFiles(join(root, "apps/app/src")));
  return out.sort();
}

/** A page in the shell: a route file under apps/app/src/routes/_app. */
const isShellRoute = (file) => file.startsWith("apps/app/src/routes/_app/");

/** What is hand-written under `root`, allowed ones left out: `{ "<file>": { "<kind>": [lines] } }`. */
export function survey(root, allow = ALLOW) {
  const out = {};
  for (const path of screenFiles(root)) {
    const file = relative(root, path).split(sep).join("/");
    const found = handWritten(readFileSync(path, "utf8"), path, { route: isShellRoute(file) });
    for (const { line, kind } of found) {
      if (allow.some((a) => a.file === file && a.kind === kind)) continue;
      out[file] ??= {};
      out[file][kind] ??= [];
      out[file][kind].push(line);
    }
  }
  return out;
}

const counts = (found) =>
  Object.fromEntries(
    Object.entries(found).map(([file, kinds]) => [
      file,
      Object.fromEntries(
        Object.entries(kinds)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([kind, lines]) => [kind, lines.length]),
      ),
    ]),
  );

/**
 * The problems of what was `found` against the `baseline` (`{ "<file>": { "<kind>": n } }`): more
 * than recorded, fewer than recorded (the baseline has to come down), an allowance for nothing.
 */
export function problems(found, baseline, { allow = ALLOW, allowed = () => true } = {}) {
  const out = [];
  for (const file of [...new Set([...Object.keys(found), ...Object.keys(baseline)])].sort()) {
    const now = found[file] ?? {};
    const was = baseline[file] ?? {};
    for (const kind of [...new Set([...Object.keys(now), ...Object.keys(was)])].sort()) {
      const lines = now[kind] ?? [];
      const before = was[kind] ?? 0;
      if (lines.length > before) {
        out.push(
          `${file}:${lines.join(",")}: ${lines.length} hand-written page width (${kind})${before ? ` (${before} when the check began)` : ""}: ${KINDS[kind]}. A page is wide, standard or narrow by its kind, and the page frame applies it`,
        );
      } else if (lines.length < before) {
        out.push(
          `${file}: has ${lines.length} hand-written page width (${kind}) where the baseline records ${before}: run node scripts/check-page-widths.mjs --update, so it cannot come back`,
        );
      }
    }
  }
  for (const entry of allow) {
    if (!allowed(entry))
      out.push(
        `scripts/check-page-widths.mjs: ALLOW names ${entry.file} for "${entry.kind}", which it does not have: remove the entry`,
      );
  }
  return out;
}

const total = (baseline) =>
  Object.values(baseline).reduce(
    (sum, kinds) => sum + Object.values(kinds).reduce((a, b) => a + b, 0),
    0,
  );

/** The baseline as it is written: `"<file> <kind>": n`, a line each and sorted. */
export function baselineText(baseline) {
  const lines = Object.keys(baseline)
    .sort()
    .flatMap((file) =>
      Object.keys(baseline[file])
        .sort()
        .map((kind) => `  ${JSON.stringify(`${file} ${kind}`)}: ${baseline[file][kind]}`),
    );
  return lines.length ? `{\n${lines.join(",\n")}\n}\n` : "{}\n";
}

/** The baseline file's text as `{ "<file>": { "<kind>": n } }`. */
export function readBaseline(text) {
  const out = {};
  for (const [key, n] of Object.entries(JSON.parse(text))) {
    const at = key.indexOf(" ");
    const file = key.slice(0, at);
    out[file] ??= {};
    out[file][key.slice(at + 1)] = n;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const baselineFile = join(root, "scripts/page-widths-baseline.json");
  const baseline = existsSync(baselineFile) ? readBaseline(readFileSync(baselineFile, "utf8")) : {};
  const found = survey(root);
  const everything = survey(root, []);
  const allowed = (entry) => Boolean(everything[entry.file]?.[entry.kind]);
  if (process.argv.includes("--update")) {
    // Only ever down: a file's line takes the smaller of what is there and what was recorded.
    // With no baseline file at all (the day the check began) it records what is there.
    const beginning = !existsSync(baselineFile);
    const next = {};
    for (const [file, kinds] of Object.entries(counts(found))) {
      for (const [kind, n] of Object.entries(kinds)) {
        const kept = beginning ? n : Math.min(n, baseline[file]?.[kind] ?? 0);
        if (!kept) continue;
        next[file] ??= {};
        next[file][kind] = kept;
      }
    }
    writeFileSync(baselineFile, baselineText(next));
    console.log(`page widths: the baseline records ${total(next)} (was ${total(baseline)})`);
  }
  const now = existsSync(baselineFile) ? readBaseline(readFileSync(baselineFile, "utf8")) : {};
  const out = problems(found, now, { allowed });
  for (const line of out) console.error(line);
  if (out.length) process.exitCode = 1;
  else
    console.log(
      `page widths: ok (no new hand-written page width; ${total(now)} from before the check are still to remove)`,
    );
}
