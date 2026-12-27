// Words that tell a person to wait ("Loading…", "Please wait"): a page, a card or a list on its way
// is drawn as a skeleton of itself (docs/ui-rules.md U54, ADR 2900). What only a screen reader says
// is let through: it has no picture to go by.
import ts from "typescript";

export const why =
  "Draw what is coming: PageSkeleton for a page or a block (packages/ui; a phone screen's is in blocks/native-base), Skeleton for a line or a card (packages/ui), with what is loading in its label for screen readers. A button that fetches more is LoadMore, which keeps its words. An old one goes when its screen is next changed.";

const READ =
  /^(?:packs\/[\w-]+\/(?:blocks|messages)|blocks|products|templates|packages\/(?:ui|client)\/src|apps\/(?:app|marketing)\/src)\//;
const NOT_READ = /(?:^|\/)(?:test|tests|testing|demo|generated)\/|\.(?:test|spec|fixture|d)\.tsx?$/;

/** At the start of a text: "loading" inside a sentence is a dock, or what could not be done. */
const WAITS =
  /^\s*(?:still loading|loading|fetching|searching|getting ready|please wait|one moment|just a moment|hang on)(?![\w-])/i;
const NEAR =
  /\b(?:loading|fetching|searching|getting ready|please wait|one moment|just a moment|hang on)\b/i;

/** Attributes a screen reader says and nobody sees. */
const HEARD = /^(?:aria-label|accessibilityLabel|accessibilityHint)$/;

/** Whether only a screen reader gets it: a label, or inside an element shown to nobody else. */
function onlyHeard(node) {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isJsxAttribute(at)) return HEARD.test(at.name.getText());
    if (ts.isJsxElement(at) && hiddenFromSight(at)) return true;
  }
  return false;
}

/** Whether the text is code's, not words: a type, a key, a state's name compared or switched on. */
function isCode(node) {
  const p = node.parent;
  // "loading" and "fetching" in small letters alone are names of states.
  return (
    /^[a-z]+$/.test(node.text) ||
    ts.isLiteralTypeNode(p) ||
    ts.isImportDeclaration(p) ||
    (ts.isPropertyAssignment(p) && p.name === node)
  );
}

const attribute = (element, name) =>
  element.openingElement.attributes.properties.find(
    (p) => ts.isJsxAttribute(p) && p.name.getText() === name,
  )?.initializer;

/** Whether an element is shown to nobody but a screen reader. */
function hiddenFromSight(element) {
  let shown = attribute(element, "className");
  if (shown && ts.isJsxExpression(shown)) shown = shown.expression;
  // Always hidden: a class put on only sometimes hides nothing the rest of the time.
  const always =
    shown && ts.isCallExpression(shown) && shown.expression.getText() === "cn"
      ? [...shown.arguments]
      : [shown];
  return always.some(
    (one) => one && ts.isStringLiteralLike(one) && /(?:^|\s)sr-only(?:\s|$)/.test(one.text),
  );
}

/** A heading or a button that stands over what is coming: its words name it, and stay. */
const STAYS = /^(?:h[1-6]|button|Button|\w+Title)$/;

/** Whether words in it say nothing about waiting: a name that stays, or a drawing. */
function isNoWait(element) {
  if (STAYS.test(element.openingElement.tagName.getText())) return true;
  const hidden = attribute(element, "aria-hidden");
  return Boolean(hidden && /^\W*true\W*$/.test(hidden.getText()));
}

/**
 * Whether an element says it is busy now: `aria-busy` or `aria-busy="true"`, not worked out, or a
 * phone's text that is a progress bar.
 */
function isBusy(element) {
  const role = attribute(element, "accessibilityRole");
  // One that says how far along it is ("3 of 10") is measuring, not waiting.
  if (role && /^\W*progressbar\W*$/.test(role.getText()))
    return !attribute(element, "accessibilityValue");
  return element.openingElement.attributes.properties.some((p) => {
    if (!ts.isJsxAttribute(p) || p.name.getText() !== "aria-busy") return false;
    const value = p.initializer;
    if (!value) return true;
    if (ts.isStringLiteral(value)) return value.text === "true";
    return ts.isJsxExpression(value) && value.expression?.kind === ts.SyntaxKind.TrueKeyword;
  });
}

/** "Checking whether this is yours…": what is going on, said while it goes on. */
const GOING_ON = /^\s*[A-Z][a-z]+ing\b[^.?!]*(?:…|\.\.\.)\s*$/;

/** Whether a condition asks if an answer is still to come: not a write's (`save.mutate`), a press's. */
function asksPending(condition) {
  const source = condition.getSourceFile().text;
  return [
    ...condition.getText().matchAll(/(?:\b(\w+)\??\.)?\bis(?:Pending|Loading|Fetching)\b/g),
  ].some(([, of]) => !of || !new RegExp(`\\b${of}\\.mutate`).test(source));
}

/**
 * Whether words are drawn because an answer is still to come: in what an `isPending` picks. A
 * button's stay ("Saving…"), and a write's: they say what the person's own press is doing.
 */
function whilePending(node) {
  let pending = false;
  for (let at = node, p = node.parent; p; at = p, p = p.parent) {
    if (ts.isJsxElement(p) && /(?:button|item|action)$/i.test(p.openingElement.tagName.getText()))
      return false;
    if (ts.isJsxAttribute(p)) return false;
    const asks =
      (ts.isIfStatement(p) && at === p.thenStatement && p.expression) ||
      (ts.isConditionalExpression(p) && at === p.whenTrue && p.condition) ||
      (ts.isBinaryExpression(p) && at === p.right && p.left);
    if (asks && asksPending(asks)) pending = true;
    if (ts.isFunctionLike(p)) break;
  }
  return pending;
}

/** Whether a person reads words in an element, written there or asked for (`t("…")`). */
function hasWords(element) {
  return element.children.some(isWords);
}

function isWords(node) {
  if (ts.isJsxText(node)) return node.text.trim() !== "";
  if (ts.isJsxElement(node)) return !hiddenFromSight(node) && !isNoWait(node) && hasWords(node);
  if (ts.isJsxFragment(node)) return hasWords(node);
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node))
    return node.expression !== undefined && isWords(node.expression);
  // Shown sometimes is shown.
  if (ts.isConditionalExpression(node)) return isWords(node.whenTrue) || isWords(node.whenFalse);
  if (ts.isBinaryExpression(node)) return isWords(node.right);
  return (
    (ts.isStringLiteralLike(node) && node.text.trim() !== "") ||
    ts.isTemplateExpression(node) ||
    ts.isPropertyAccessExpression(node) ||
    (ts.isCallExpression(node) && node.expression.getText() === "t")
  );
}

/** The waiting words one file shows: `{ line, say }`. */
export function waitingIn(file, source) {
  if (!NEAR.test(source) && !/aria-busy|progressbar|is(?:Pending|Loading|Fetching)/.test(source))
    return [];
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const add = (node, say) => {
    const line = tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    if (!found.some((one) => one.line === line)) found.push({ line, say });
  };
  const visit = (node) => {
    const words =
      ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node)
        ? node.text
        : "";
    if (WAITS.test(words) && !isCode(node) && !onlyHeard(node)) {
      add(node, `"${words.trim().replace(/\s+/g, " ").slice(0, 80)}" is waiting words`);
    } else if (GOING_ON.test(words) && !onlyHeard(node) && whilePending(node)) {
      add(node, `"${words.trim().replace(/\s+/g, " ").slice(0, 80)}" is waiting words`);
    }
    // "Searching…", or words from a pack's messages: whatever they say, a person reads them and waits.
    if (ts.isJsxElement(node) && isBusy(node) && hasWords(node) && !hiddenFromSight(node))
      add(node, "words in an element marked busy are waiting words");
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

export function find({ files, read }) {
  return files
    .filter((file) => /\.tsx?$/.test(file) && READ.test(file) && !NOT_READ.test(file))
    .flatMap((file) => waitingIn(file, read(file)).map((one) => ({ file, ...one })));
}
