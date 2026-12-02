#!/usr/bin/env node
// Staff see things as they know them, never the machine's names for them (docs/ui-rules.md U14,
// U34 tests 1 and 9; docs/screen-standards.md R5). This check, run by `pnpm lint`, reads the
// screens' code (the app, the blocks, the packs' clients and blocks) and refuses:
//
// - an id, slug or code rendered as words: a JSX text child (`{order.id}`, `{personId}`,
//   `{slug}`, `#{id.slice(0, 8)}`, `{title ?? id}`), or one in the words of a `title`, `label`,
//   `aria-label`, `description`, `placeholder`, `alt`, `heading`, `subtitle`, `emptyTitle` or
//   `children` prop, written bare or in a template string;
// - link or button words that name a kind of record where its name belongs: "View order",
//   "Open person", "View record".
//
// An id passed where it is machinery (a `key`, `href`, `to`, `params`, `value`, `id`, `data-*`
// attribute, or an argument to a call) is not shown and passes. What the AST cannot see: an id
// put into a variable first and the variable shown (`const label = order.id; … {label}`), or an
// id a helper turns into words. Those are found by review; this keeps the plain ones from coming
// back.
//
//   node scripts/check-shown-ids.mjs    fails on an id or slug shown as words
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The folders read, from the repository root. A pack's folders are found under `packs/<id>/`. */
export const ROOTS = ["apps/app/src", "blocks"];
const PACK_FOLDERS = ["client", "blocks"];

/**
 * Shown on purpose, with why. `file` is from the repository root and `line` the text on the
 * refused line (a part of it is enough), so the entry moves with the code and fails once the
 * line is gone.
 * @type {{ file: string, line: string, why: string }[]}
 */
export const ALLOW = [
  // Codes a person reads and types: shown large, as the code, beside words that say what it is.
  {
    file: "apps/app/src/components/agreements/sign-at-desk.tsx",
    line: "{code}",
    why: "the one-time code staff type on the desk device to pair it: it is the thing to type",
  },
  {
    file: "apps/app/src/routes/_app/settings/devices.tsx",
    line: "{made.code}",
    why: "the one-time code typed on a device to enrol it: it is the thing to type",
  },
  {
    file: "packs/ticketing/blocks/ticketing-native-ticket/ticket-screen.tsx",
    line: "{ticket.code}",
    why: "the holder's own ticket code under its QR, which they read out at the door when the QR will not scan",
  },
  // Codes people know things by.
  {
    file: "apps/app/src/routes/_app/settings/general.tsx",
    line: "{code} · {currencyName(code)}",
    why: "a currency by its code and name (AUD · Australian dollar): the code is how money is written",
  },
  {
    file: "apps/app/src/routes/_app/settings/orders.tsx",
    line: "{code} · {currencyName(code)}",
    why: "a currency by its code and name (AUD · Australian dollar): the code is how money is written",
  },
  {
    file: "apps/app/src/routes/_app/setup.tsx",
    line: "{code}",
    why: "a currency picked by its code (AUD) in the first set-up",
  },
  {
    file: "apps/app/src/components/fields/field-widgets.tsx",
    line: "{named ?? code}",
    why: "a state or region by its name, else its postal code (NSW): the code is what people write on an address",
  },
  // Settings → Platform: the machinery, for admins (U14 allows it there).
  {
    file: "apps/app/src/components/automations/runs-tab.tsx",
    line: "{step.error.code}: {step.error.message}",
    why: "Settings → Platform, an automation run's log: the error's code is what an admin reports",
  },
  {
    file: "apps/app/src/components/automations/runs-tab.tsx",
    line: '(op.code ?? "failed")',
    why: "Settings → Platform, an automation run's log: what each call answered, by its code",
  },
  {
    file: "apps/app/src/components/automations/source-tabs.tsx",
    line: "detail.extensionLabel ?? detail.extensionId",
    why: "Settings → Platform, an installed feature's source: named by its id only when it declares no label",
  },
  {
    file: "apps/app/src/routes/_app/automations/index.tsx",
    line: "item.extensionLabel ?? item.extensionId",
    why: "Settings → Platform, the automations list: a feature named by its id only when it declares no label",
  },
  {
    file: "apps/app/src/routes/_app/settings/extensions.tsx",
    line: "{ext.id} · v{ext.version}",
    why: "Settings → Platform, installed features: the id, version and commit are what an admin installs and rolls back by",
  },
  {
    file: "apps/app/src/routes/_app/settings/extensions.tsx",
    line: "ext.label ?? ext.id",
    why: "Settings → Platform, installed features: a feature named by its id only when it declares no label",
  },
  {
    file: "apps/app/src/routes/_app/settings/ai.tsx",
    line: "gatewayId",
    why: "Settings → Platform, AI: the AI Gateway the admin typed in, said back as they typed it",
  },
  {
    file: "apps/app/src/routes/_app/settings/audit.tsx",
    line: "{entry.pendingActionId}",
    why: "Settings → Platform, the audit log: a support reference tying an entry to its approval",
  },
  {
    file: "apps/app/src/routes/_app/settings/audit.tsx",
    line: "{change.recordId}",
    why: "Settings → Platform, the audit log: the record a change was to, kept after the record is erased",
  },
];

/** A name that holds an id, a slug or a code: `id`, `orderId`, `slug`, `pageSlug`, `code`. */
const ID_NAME = /^(?:id|[a-z][A-Za-z]*Id|slug|[a-z][A-Za-z]*Slug|code|ticketCode|bookingCode)$/;

/** Props whose value is words a person reads. */
const WORD_PROPS = new Set([
  "title",
  "label",
  "aria-label",
  "description",
  "placeholder",
  "alt",
  "heading",
  "subtitle",
  "emptyTitle",
  "children",
]);

/** The kinds of record a link may not name in place of the record's own name. */
const KINDS =
  "order|person|people|member|record|booking|subscription|ticket|invoice|quote|customer|contact|deal|lead|conversation|organisation|organization|refund|enrolment|entry";
const VERB_KIND = new RegExp(`^\\s*(?:View|Open|Go to) (?:the |this )?(?:${KINDS})\\s*$`, "i");

/** The name an expression is read by, when it is an identifier or a property: `order.id` → `id`. */
function nameOf(node) {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression))
    return node.argumentExpression.text;
  return null;
}

/**
 * True when `node`, as words, is an id: the id itself, a piece of it (`id.slice(0, 8)`,
 * `id.toUpperCase()`), either side of `??`/`||`, a branch of `?:`, or a part of a template.
 */
export function showsId(node) {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node)
  )
    node = node.expression;
  const name = nameOf(node);
  if (name !== null) return ID_NAME.test(name);
  // `String(x.id)`: the id as words.
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "String" &&
    node.arguments[0]
  )
    return showsId(node.arguments[0]);
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const method = node.expression.name.text;
    if (/^(slice|substring|substr|toUpperCase|toLowerCase|replace|trim|padStart)$/.test(method))
      return showsId(node.expression.expression);
    return false;
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.PlusToken
    )
      return showsId(node.left) || showsId(node.right);
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return showsId(node.right);
    return false;
  }
  if (ts.isConditionalExpression(node)) return showsId(node.whenTrue) || showsId(node.whenFalse);
  if (ts.isTemplateExpression(node)) return node.templateSpans.some((s) => showsId(s.expression));
  return false;
}

/** True when `node` is `a ?? b.id` (or `||`, or a chain of them) ending in an id. */
function fallsBackToId(node) {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) node = node.expression;
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "String"
  )
    return node.arguments[0] ? fallsBackToId(node.arguments[0]) : false;
  if (!ts.isBinaryExpression(node)) return false;
  const op = node.operatorToken.kind;
  if (op !== ts.SyntaxKind.QuestionQuestionToken && op !== ts.SyntaxKind.BarBarToken) return false;
  return showsId(node.right) || fallsBackToId(node.left);
}

/** The ids and kind-named links shown in one file's text: `{ line, what, text }`. */
export function shownIds(source, fileName = "screen.tsx") {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const lines = source.split("\n");
  const found = [];
  const at = (node, what) => {
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    found.push({ line, what, text: lines[line - 1].trim() });
  };
  const visit = (node) => {
    // A JSX text child: `{order.id}` between tags.
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)) &&
      showsId(node.expression)
    )
      at(node, "an id or slug shown as words");
    // A prop that holds words: `title={order.id}`, `label={`Order ${id}`}`.
    if (ts.isJsxAttribute(node) && WORD_PROPS.has(node.name.getText(file))) {
      const init = node.initializer;
      if (init && ts.isJsxExpression(init) && init.expression && showsId(init.expression))
        at(node, `an id or slug in ${node.name.getText(file)}`);
    }
    // A name that falls back to an id: `title: p.name ?? p.id`, `const label = x.title ?? x.id`.
    // Only the fallback form is read here: an id given as an id (`id: p.id`) is not words.
    const named =
      (ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node)) &&
      node.initializer &&
      /^(title|label|name|heading|subtitle|text)$/.test(node.name.getText(file))
        ? node.initializer
        : null;
    if (named && fallsBackToId(named)) at(node, "a name that falls back to an id");
    // A toast's words: `toast.success(`Kept the payment on ${id}`)`.
    if (
      ts.isCallExpression(node) &&
      /^toast(\.\w+)?$/.test(node.expression.getText(file)) &&
      node.arguments[0] &&
      showsId(node.arguments[0])
    )
      at(node, "an id or slug in a toast");
    // Link words that name a kind: "View order", "Open person".
    if (ts.isJsxText(node) && VERB_KIND.test(node.text.replace(/\s+/g, " ")))
      at(node, `"${node.text.trim()}" where the record's name belongs`);
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      VERB_KIND.test(node.text) &&
      (ts.isJsxExpression(node.parent) ||
        (ts.isJsxAttribute(node.parent) && WORD_PROPS.has(node.parent.name.getText(file))) ||
        (ts.isPropertyAssignment(node.parent) &&
          /^(label|title)$/.test(node.parent.name.getText(file))) ||
        ts.isBinaryExpression(node.parent))
    )
      at(node, `"${node.text}" where the record's name belongs`);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (
      /\.(ts|tsx)$/.test(entry) &&
      !/\.(test|spec)\./.test(entry) &&
      !entry.endsWith(".d.ts")
    )
      out.push(path);
  }
}

/** Every file the check reads, from the repository root. */
export function files(root) {
  const dirs = ROOTS.map((d) => join(root, d));
  const packs = join(root, "packs");
  if (existsSync(packs)) {
    for (const id of readdirSync(packs)) {
      for (const folder of PACK_FOLDERS) dirs.push(join(packs, id, folder));
    }
  }
  const out = [];
  for (const dir of dirs) if (existsSync(dir)) walk(dir, out);
  return out.map((p) => relative(root, p).split(sep).join("/")).sort();
}

export function check(root, allow = ALLOW) {
  const problems = [];
  const used = new Set();
  for (const file of files(root)) {
    for (const f of shownIds(readFileSync(join(root, file), "utf8"), file)) {
      const entry = allow.find((a) => a.file === file && f.text.includes(a.line));
      if (entry) {
        used.add(entry);
        continue;
      }
      problems.push(`${file}:${f.line}: ${f.what}: ${f.text}`);
    }
  }
  for (const entry of allow) {
    if (!used.has(entry))
      problems.push(
        `scripts/check-shown-ids.mjs: ALLOW names ${entry.file} for "${entry.line}", which it no longer shows: remove the entry`,
      );
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = check(root);
  if (problems.length) {
    console.error(
      `Staff see names, never ids (U14, U34.1, R5): ${problems.length} shown.\n` +
        problems.map((p) => `  ${p}`).join("\n") +
        "\nShow the record's name (add it to the operation's output if the screen lacks it), or add the line to ALLOW in scripts/check-shown-ids.mjs with why.",
    );
    process.exit(1);
  }
  console.log("Shown ids check passed: screens show names, not ids or slugs.");
}
