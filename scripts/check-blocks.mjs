#!/usr/bin/env node
// The block lint (stage 24, ADR 0424): a block holds no rules. Prices, places and what a customer
// may see are the host's (ADRs 0401, 0404); a block that calculates a price, checks a capacity or
// checks a permission instead of calling an operation is refused. Run by `pnpm lint` over every
// block (blocks/*, packs/*/blocks/*), and by its tests over fixtures.
//
// It reads the code with comments and string contents removed, so words in copy ("Total") are
// not code. It is a lint, not a proof: what it cannot see, review does.
//
// A block marked `"noPurchase": true` in its block.json (stage 42: the app's course screens, as
// the owner decided buying is on the web only) may also not buy: no order or checkout operation
// in its `operations`, and no price, buy hook or checkout in its code. Stage 32a adds the
// subscription's billing operations (start, cancel, resume, the portal) and their hooks, and holds
// every native block to them whether marked or not: in the app a subscription is read only.
// Stage 171 lets the app sell what is used in person, by card: a block that does is not marked, and
// a marked one may not name that either.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  BILLING_HOOK,
  BILLING_OPERATION,
  codeOnly,
  IN_APP_HOOK,
  IN_APP_OPERATION,
  PURCHASE_OPERATION,
} from "../packages/create-composable-os/src/purchase-rules.ts";

// The buying and billing rules are shared with `cos app check`, which holds a client's own app
// code to them (stage 63, ADR 0905).
export { codeOnly };

const MONEY = "\\w*(?:price|amount|total|subtotal|tax|vat|discount|fee|cost|charge)\\w*";
const PLACES = "\\w*(?:capacity|available|remaining|places|seats|spots|stock|soldout|left)\\w*";

/** What a block may not do, each with the pattern that finds it and what to do instead. */
export const RULES = [
  {
    id: "price-calculation",
    pattern: new RegExp(
      `\\b${MONEY}\\b\\s*[-+*/%]=?\\s*[\\w(.]|[\\w).]\\s*[-+*/%]=?\\s*\\b${MONEY}\\b|\\b${MONEY}\\b[^;\\n]*\\.reduce\\(|Math\\.(?:round|floor|ceil)\\([^)]*\\b${MONEY}\\b`,
      "i",
    ),
    message:
      "calculates a price: prices are the host's (the sellable behaviour); show what an operation returns",
  },
  {
    id: "capacity-check",
    pattern: new RegExp(
      `\\b${PLACES}\\b\\s*(?:<=?|>=?|===?|!==?)\\s*[\\w(.]|[\\w).]\\s*(?:<=?|>=?)\\s*\\b${PLACES}\\b`,
      "i",
    ),
    message:
      "checks a capacity: places are the host's (the capacity behaviour); call the operation and show its answer",
  },
  {
    id: "permission-check",
    pattern:
      /\b(?:roles?|permissions?)\b\s*(?:===?|!==?|\.includes\()|\b(?:isAdmin|isStaff|hasPermission|hasRole|canAccess)\b|\.role\s*(?:===?|!==?)/,
    message:
      "checks a permission: what a caller may see or do is the host's (audiences and the visibility seam); call an operation open to them",
  },
];

/** What a `noPurchase` block may not name in its code: buying, and any price. */
const PURCHASE_CODE =
  /\b(?:price|prices|useBuy\w*|checkout|orderStart|formatPrice|formatMinor|useSubscribe|useCancelSubscription|useResumeSubscription|useBillingPortal|useCoolOff)\b/;
const NATIVE_BILLING =
  "is a native block that changes a subscription: in the app a subscription is read only; billing is on the web";
const NO_PURCHASE =
  "buys or shows a price in a block marked noPurchase: buying is on the web only; show no price and no buy button";

/** The problems of a `noPurchase` block's code: `{ line, rule, message }`. */
export function lintNoPurchase(source) {
  const problems = [];
  codeOnly(source)
    .split("\n")
    .forEach((line, index) => {
      if (PURCHASE_CODE.test(line) || IN_APP_HOOK.test(line))
        problems.push({ line: index + 1, rule: "no-purchase", message: NO_PURCHASE });
    });
  return problems;
}

const BILLING_CODE = BILLING_HOOK;

/** The problems of a native block's code that changes a subscription: `{ line, rule, message }`. */
export function lintNativeBilling(source) {
  const problems = [];
  codeOnly(source)
    .split("\n")
    .forEach((line, index) => {
      if (BILLING_CODE.test(line))
        problems.push({ line: index + 1, rule: "native-billing", message: NATIVE_BILLING });
    });
  return problems;
}

/** A billing operation named in a string, read in the raw source (strings are not blanked). */
const BILLING_NAME = /["'`]subscription\.(?:start|cancel|resume|portal|change|pause|coolOff)["'`]/;

/** A native block that names a subscription's billing operation as a string: `{ line, … }`. */
export function lintBillingNames(source) {
  const problems = [];
  source.split("\n").forEach((line, index) => {
    if (BILLING_NAME.test(line))
      problems.push({ line: index + 1, rule: "native-billing", message: NATIVE_BILLING });
  });
  return problems;
}

/** An operation's name as a string: a core one with a verb, or an extension tool's. */
const OPERATION_NAME =
  /["'`]((?:subscription|order|media|access|public|my|record)\.[a-z][a-zA-Z]*|x\.[a-z0-9]+\.[a-z][a-zA-Z0-9]*)["'`]/g;

/**
 * Operations a block's code names that its block.json does not list (what `cos add` tells a
 * client app to allow): the list must say everything the block calls.
 */
export function lintUnlisted(source, listed) {
  const problems = [];
  const known = new Set(listed);
  source.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(OPERATION_NAME)) {
      if (!known.has(match[1])) {
        problems.push({
          line: index + 1,
          rule: "unlisted-operation",
          message: `names ${match[1]}, which its block.json does not list in operations`,
        });
      }
    }
  });
  return problems;
}

/** The problems in one file's text: `{ line, rule, message }`. */
export function lintSource(source) {
  const problems = [];
  codeOnly(source)
    .split("\n")
    .forEach((line, index) => {
      for (const rule of RULES) {
        // An attribute's name (data-avatar=) is not a sum: its hyphens are no minus.
        const code = line.replace(/\b(?:data|aria)(?:-\w+)+=/g, (name) =>
          name.replaceAll("-", "_"),
        );
        if (rule.pattern.test(code))
          problems.push({ line: index + 1, rule: rule.id, message: rule.message });
      }
    });
  return problems;
}

// A native block's text and icons take their colour from the block theme (`native-base/theme.ts`):
// React Native draws a <Text> with no colour black, invisible on a dark theme. Every <Text> not
// inside another (which inherits) has a style with a colour, a <TextInput> a colour and a
// placeholder colour, an <ActivityIndicator> a colour, and every colour a native block names is
// the theme's: no colour literal outside theme.ts (and brands.ts, the themes it takes). The same styles name a font (theme.font.family,
// Inter unless the company's brand changes it): React Native has no default font of the app's, so
// a <Text> with none is drawn in the phone's own.
const THEMED =
  "takes no colour from the theme: React Native draws it black, unreadable on a dark theme; give it a style with color: theme.color.*";
const UNFONTED =
  "names no font: React Native draws it in the phone's own; give it a style with fontFamily: theme.font.family";
const LITERAL_COLOUR =
  "names a colour of its own: take it from native-base/theme.ts (theme.color.*), so the company's theme reaches it";
const COLOUR_LITERAL = /^(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\(.*\)|white|black)$/i;
// Words in the danger colour fall short of 4.5:1 on a surface (WCAG 2.2 AA, U23): the theme's
// `danger` is for borders, icons and fills, and words that say what went wrong use `dangerText`.
const DANGER_TEXT =
  "writes words in theme.color.danger, which is for borders, icons and fills and is not readable (4.5:1) on every surface: use theme.color.dangerText";
const DANGER_COLOUR = /\btheme\.color\.danger\b(?!Text|Surface)/;

/** True when `node` is, or reads from, the theme (`theme.color.text`, `cond ? theme.a : theme.b`). */
function fromTheme(node) {
  if (ts.isParenthesizedExpression(node)) return fromTheme(node.expression);
  if (ts.isConditionalExpression(node))
    return fromTheme(node.whenTrue) && fromTheme(node.whenFalse);
  let root = node;
  while (ts.isPropertyAccessExpression(root) || ts.isElementAccessExpression(root))
    root = root.expression;
  return root !== node && ts.isIdentifier(root) && root.text === "theme";
}

/** The `StyleSheet.create({...})` objects of a file, by the name they are bound to. */
function styleSheets(file) {
  const sheets = new Map();
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      node.initializer.expression.getText(file) === "StyleSheet.create" &&
      node.initializer.arguments[0] &&
      ts.isObjectLiteralExpression(node.initializer.arguments[0])
    ) {
      const styles = new Map();
      for (const prop of node.initializer.arguments[0].properties) {
        if (ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer))
          styles.set(prop.name.getText(file), prop.initializer);
      }
      sheets.set(node.name.text, styles);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return sheets;
}

function hasKey(object, file, key) {
  return object.properties.some(
    (p) =>
      (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
      p.name.getText(file) === key,
  );
}

/** True when the style expression surely gives `key` (`color`, `fontFamily`): every branch does. */
function styleHas(node, file, sheets, key) {
  if (!node) return false;
  if (ts.isParenthesizedExpression(node)) return styleHas(node.expression, file, sheets, key);
  if (ts.isObjectLiteralExpression(node)) return hasKey(node, file, key);
  if (ts.isArrayLiteralExpression(node))
    return node.elements.some((e) => styleHas(e, file, sheets, key));
  if (ts.isConditionalExpression(node))
    return (
      styleHas(node.whenTrue, file, sheets, key) && styleHas(node.whenFalse, file, sheets, key)
    );
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
    const style = sheets.get(node.expression.text)?.get(node.name.text);
    return style ? hasKey(style, file, key) : false;
  }
  return false;
}

function attribute(element, name) {
  const attr = element.attributes.properties.find(
    (a) => ts.isJsxAttribute(a) && a.name.getText() === name,
  );
  if (!attr) return undefined;
  const init = attr.initializer;
  if (init && ts.isJsxExpression(init)) return init.expression ?? null;
  return init ?? null;
}

/** The problems of a native block's file: text and icons with no themed colour. */
export function lintNativeColour(source, fileName = "block.tsx") {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const sheets = styleSheets(file);
  // React Native's own components, by the names this file gives them; native-base's themed Text
  // (`native-base/text.tsx`) takes its colour from the theme already.
  const native = new Map();
  for (const statement of file.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === "react-native" &&
      statement.importClause?.namedBindings &&
      ts.isNamedImports(statement.importClause.namedBindings)
    ) {
      for (const el of statement.importClause.namedBindings.elements)
        native.set(el.name.text, (el.propertyName ?? el.name).text);
    }
  }
  const problems = [];
  const at = (node, rule, message) =>
    problems.push({
      line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
      rule,
      message,
    });
  const opening = (node) =>
    ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
  const insideText = (node) => {
    for (let up = node.parent; up; up = up.parent) {
      const o = opening(up);
      if (
        o &&
        (native.get(o.tagName.getText(file)) === "Text" || o.tagName.getText(file) === "Text")
      )
        return true;
    }
    return false;
  };
  const visit = (node) => {
    const element = opening(node);
    if (element) {
      const tag = native.get(element.tagName.getText(file));
      const style = attribute(element, "style");
      if ((tag === "Text" && !insideText(node)) || tag === "TextInput") {
        if (!styleHas(style, file, sheets, "color"))
          at(element, "native-text-colour", `has a <${tag}> that ${THEMED}`);
        if (!styleHas(style, file, sheets, "fontFamily"))
          at(element, "native-text-font", `has a <${tag}> that ${UNFONTED}`);
      }
      if (tag === "TextInput" && !attribute(element, "placeholderTextColor"))
        at(
          element,
          "native-text-colour",
          `has a <TextInput> with no placeholderTextColor: give it theme.color.muted`,
        );
      if (tag === "ActivityIndicator" && !attribute(element, "color"))
        at(
          element,
          "native-text-colour",
          `has an <ActivityIndicator> that ${THEMED.replace("a style with color", "color")}`,
        );
    }
    if (
      ts.isJsxAttribute(node) &&
      /^(?:color|placeholderTextColor|tintColor)$/.test(node.name.getText(file))
    ) {
      const value =
        node.initializer && ts.isJsxExpression(node.initializer)
          ? node.initializer.expression
          : node.initializer;
      if (value && !fromTheme(value))
        at(
          node,
          "native-text-colour",
          `has a ${node.name.getText(file)} that ${THEMED.replace("; give it a style with color: theme.color.*", "")}: use theme.color.*`,
        );
    }
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(file) === "color" &&
      DANGER_COLOUR.test(node.initializer.getText(file))
    )
      at(node, "native-danger-text", DANGER_TEXT);
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      COLOUR_LITERAL.test(node.text)
    )
      at(node, "native-literal-colour", LITERAL_COLOUR);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return problems;
}

// A block's `dependsOn` is what `cos add` copies with it (ADR 0424), so it says exactly what the
// block's files import from the blocks beside it (`../ui-select/select.tsx`): an import of a
// block it does not list would not compile in a client app, and a block listed for nothing is
// copied for nothing. Issue #577.
/**
 * Blocks listed and not imported, on purpose: `"<block>": { "<dependency>": "why" }`. A block
 * that is handed another's component as a prop still needs it copied.
 */
export const GIVEN = {
  "courses-player": {
    "content-rich-text":
      "the lesson's rich text is drawn by a renderer passed in as a prop (ADR 0478): the page that mounts the player imports Content's renderer, so it is copied with the player",
  },
  "courses-native-player": {
    "content-native-rich-text":
      "as courses-player: the native renderer is passed in as a prop, and copied with the player",
  },
};

const BLOCK_IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;

/**
 * The problems of a block's `dependsOn` against its files' imports: `{ file, line, message }`.
 * `names` is every block's name; an import of a folder beside the block that is not a block (the
 * app's own generated wiring, a shared constant) is not a dependency.
 */
export function lintDependsOn(dir, spec, names, given = GIVEN) {
  const problems = [];
  const name = basename(dir);
  const listed = spec.dependsOn ?? [];
  const imported = new Set();
  for (const file of codeFiles(dir)) {
    codeOnlyKeepingStrings(readFileSync(file, "utf8"))
      .split("\n")
      .forEach((text, index) => {
        for (const match of text.matchAll(BLOCK_IMPORT)) {
          const target = relative(dirname(dir), resolve(dirname(file), match[1])).split(sep)[0];
          if (target === name || target === ".." || !names.has(target)) continue;
          imported.add(target);
          if (!listed.includes(target)) {
            problems.push({
              file,
              line: index + 1,
              message: `imports ${target}, which its block.json does not list in dependsOn: cos add would not copy it, and a client app would not compile`,
            });
          }
        }
      });
  }
  for (const dep of listed) {
    if (!imported.has(dep) && !given[name]?.[dep]) {
      problems.push({
        file: join(dir, "block.json"),
        line: 1,
        message: `lists ${dep} in dependsOn and imports nothing from it: remove it, or say why in GIVEN (scripts/check-blocks.mjs)`,
      });
    }
  }
  for (const dep of Object.keys(given[name] ?? {})) {
    if (!listed.includes(dep) || imported.has(dep)) {
      problems.push({
        file: join(dir, "block.json"),
        line: 1,
        message: `is in GIVEN for ${dep}, which it ${imported.has(dep) ? "imports" : "does not list"}: remove the entry (scripts/check-blocks.mjs)`,
      });
    }
  }
  return problems;
}

// A pack's block never reaches into another pack by a path (ADR 1790): `cos add` does not copy a
// path out of the pack, so the copy would not compile. Nor does one skin import the other's screens
// (ADR 0401), from a library or from the block beside it: web and native share a pack's client,
// never a view.

/** Blocks that reached into another pack before the rule. Remove one with its import. */
export const REACHES = {
  "rostering-away": "jobs",
  "rostering-time": "jobs",
};

const NATIVE_ONLY = /^(?:react-native(?:$|[-/])|expo(?:$|[-/])|@react-native|@expo\/)/;
const WEB_ONLY = /^(?:react-dom|radix-ui|@radix-ui|lucide-react|@composable-os\/ui)(?:$|\/)/;

/** The skin of the block a path is in (`undefined` when it is in no block). */
function skinAt(root, path) {
  const block = /^(?:.*\/)?blocks\/[^/]+(?=\/)/.exec(path)?.[0];
  const spec = block && join(root, block, "block.json");
  return spec && existsSync(spec) ? JSON.parse(readFileSync(spec, "utf8")).skin : undefined;
}

/** The imports a block may not have: another pack's files, and the other skin's screens. */
export function lintReach(dir, spec, root, reaches = REACHES) {
  const problems = [];
  const pack = /^packs\/([^/]+)\//.exec(relative(root, dir).split(sep).join("/"))?.[1];
  let reached = false;
  for (const file of codeFiles(dir)) {
    if (/\.test\./.test(file)) continue;
    codeOnlyKeepingStrings(readFileSync(file, "utf8"))
      .split("\n")
      .forEach((text, index) => {
        for (const match of text.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
          const at = (rule, message) => problems.push({ file, line: index + 1, rule, message });
          const from = match[1];
          if (from.startsWith(".")) {
            const target = relative(root, resolve(dirname(file), from))
              .split(sep)
              .join("/");
            const other = /^packs\/([^/]+)\//.exec(target)?.[1];
            if (!other || other === pack) {
              const skin = skinAt(root, target);
              if (spec.skin && skin && skin !== spec.skin)
                at(
                  "other-skin",
                  `is a ${spec.skin} block that imports ${target}, a ${skin} one: share the logic, not the screen (ADR 0401)`,
                );
              continue;
            }
            reached = true;
            if (reaches[basename(dir)] !== other)
              at(
                "other-pack",
                `imports ${target}: cos add does not copy a path into another pack, so a client app would not compile (docs/guides/client-apps-and-blocks.md)`,
              );
          } else if (spec.skin === "web" && NATIVE_ONLY.test(from))
            at(
              "other-skin",
              `is a web block that imports ${from}: share the logic, not the screen (ADR 0401)`,
            );
          else if (spec.skin === "native" && WEB_ONLY.test(from))
            at(
              "other-skin",
              `is a native block that imports ${from}: share the logic, not the screen (ADR 0401)`,
            );
        }
      });
  }
  if (reaches[basename(dir)] && !reached)
    problems.push({
      file: join(dir, "block.json"),
      line: 1,
      rule: "other-pack",
      message:
        "is in REACHES and reaches no other pack: remove the entry (scripts/check-blocks.mjs)",
    });
  return problems;
}

/**
 * The files a block has and its block.json does not list: `cos add` copies exactly what `files`
 * lists, so a client app would be missing them. And the files it lists that are not there.
 */
export function lintFiles(dir, spec) {
  const listed = new Set(spec.files ?? []);
  const has = blockFiles(dir).map((file) => relative(dir, file).split(sep).join("/"));
  // The LICENSE is added when the block is published.
  const missing = [...listed].filter((file) => file !== "LICENSE" && !has.includes(file));
  const gone = missing.map((file) => ({
    file: join(dir, "block.json"),
    line: 1,
    message: `lists ${file} in files, which is not in the block`,
  }));
  const unlisted = has
    .filter((file) => file !== "block.json" && !listed.has(file))
    .map((file) => ({
      file: join(dir, "block.json"),
      line: 1,
      message: `has ${file}, which its block.json does not list in files: cos add would not copy it, and a client app would not compile`,
    }));
  return [...unlisted, ...gone];
}

/** A file's text with its comments blanked and its strings kept: an import in a comment is not one. */
function codeOnlyKeepingStrings(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/^\s*\/\/.*$/gm, "");
}

/** Every block folder (one with a block.json) under the given roots. */
export function blockFolders(root) {
  const found = [];
  const scan = (parent) => {
    if (!existsSync(parent)) return;
    for (const name of readdirSync(parent)) {
      const dir = join(parent, name);
      if (statSync(dir).isDirectory() && existsSync(join(dir, "block.json"))) found.push(dir);
    }
  };
  scan(join(root, "blocks"));
  if (existsSync(join(root, "packs"))) {
    for (const pack of readdirSync(join(root, "packs"))) scan(join(root, "packs", pack, "blocks"));
  }
  return found;
}

/** Lints the blocks in `folders`; returns lines to print, empty when every block is clean. */
export function lintBlocks(folders, root) {
  const out = [];
  const names = new Set([...blockFolders(root), ...folders].map((dir) => basename(dir)));
  for (const dir of folders) {
    const spec = JSON.parse(readFileSync(join(dir, "block.json"), "utf8"));
    for (const p of lintDependsOn(dir, spec, names)) {
      out.push(`${relative(root, p.file)}:${p.line}: depends-on: the block ${p.message}`);
    }
    for (const p of lintFiles(dir, spec)) {
      out.push(`${relative(root, p.file)}:${p.line}: files: the block ${p.message}`);
    }
    for (const p of lintReach(dir, spec, root)) {
      out.push(`${relative(root, p.file)}:${p.line}: ${p.rule}: the block ${p.message}`);
    }
    const noPurchase = spec.noPurchase === true;
    // The screens a push may open (ADR 0670): a native block's, each a name a kind's `open` uses.
    if (spec.screens !== undefined) {
      const ok =
        spec.skin === "native" &&
        Array.isArray(spec.screens) &&
        spec.screens.every((s) => typeof s === "string" && /^[a-z][a-zA-Z0-9]{0,39}$/.test(s));
      if (!ok) {
        out.push(
          `${relative(root, join(dir, "block.json"))}: screens: only a native block declares screens, each a camelCase name`,
        );
      }
    }
    if (spec.skin === "native" && !noPurchase) {
      for (const op of spec.operations ?? []) {
        if (BILLING_OPERATION.test(op)) {
          out.push(
            `${relative(root, join(dir, "block.json"))}: native-billing: the block lists ${op}: it ${NATIVE_BILLING}`,
          );
        }
      }
    }
    if (noPurchase) {
      for (const op of spec.operations ?? []) {
        if (PURCHASE_OPERATION.test(op) || IN_APP_OPERATION.test(op)) {
          out.push(
            `${relative(root, join(dir, "block.json"))}: no-purchase: the block lists ${op}: ${NO_PURCHASE}`,
          );
        }
      }
    }
    for (const file of codeFiles(dir)) {
      const text = readFileSync(file, "utf8");
      const native = spec.skin === "native";
      for (const p of [
        ...lintSource(text),
        ...(noPurchase ? lintNoPurchase(text) : []),
        ...(native && !noPurchase ? lintNativeBilling(text) : []),
        ...(native ? lintBillingNames(text) : []),
        ...(native && /\.[jt]sx$/.test(file) ? lintNativeColour(text, file) : []),
        ...(native &&
        /\.[jt]s$/.test(file) &&
        // The theme, and the library's themes it takes (brands.ts, written from design/tokens).
        !file.endsWith(`native-base${sep}theme.ts`) &&
        !file.endsWith(`native-base${sep}brands.ts`)
          ? lintNativeColour(text, file).filter((p) => p.rule === "native-literal-colour")
          : []),
        ...lintUnlisted(text, spec.operations ?? []),
      ]) {
        out.push(`${relative(root, file)}:${p.line}: ${p.rule}: the block ${p.message}`);
      }
    }
  }
  return out;
}

/** Every file of a block, its subfolders' too. */
function blockFiles(dir) {
  return readdirSync(dir)
    .filter((name) => !name.startsWith("."))
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? blockFiles(path) : [path];
    });
}

/** Every code file of a block, its subfolders' too. */
export function codeFiles(dir) {
  return blockFiles(dir).filter((file) => /\.(tsx?|jsx?|mjs|cjs)$/.test(file));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const folders = process.argv.slice(2).length
    ? process.argv.slice(2).map((d) => join(process.cwd(), d))
    : blockFolders(root);
  const problems = lintBlocks(folders, root);
  for (const line of problems) console.error(line);
  if (problems.length) process.exitCode = 1;
  else
    console.log(
      `blocks: ok (${folders.length} blocks hold no rules, and each lists its files and the blocks it imports)`,
    );
}
