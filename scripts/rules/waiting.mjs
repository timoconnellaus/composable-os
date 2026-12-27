// Words that tell a person to wait ("Loading…", "Please wait"): a page, a card or a list on its way
// is drawn as a skeleton of itself (docs/ui-rules.md U54, ADR 2900). What only a screen reader says
// is let through: it has no picture to go by.
import ts from "typescript";

export const why =
  "Draw what is coming: PageSkeleton for a page or a block, Skeleton for a line or a card (packages/ui), with what is loading in its label for screen readers. A button that fetches more is LoadMore, which keeps its words. An old one goes when its screen is next changed.";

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

/** Whether an element is shown to nobody but a screen reader. */
function hiddenFromSight(element) {
  const shown = element.openingElement.attributes.properties.find(
    (p) => ts.isJsxAttribute(p) && p.name.getText() === "className",
  );
  // Always hidden: a class put on only sometimes hides nothing the rest of the time.
  return Boolean(
    shown?.initializer &&
      ts.isStringLiteral(shown.initializer) &&
      /(?:^|\s)sr-only(?:\s|$)/.test(shown.initializer.text),
  );
}

/** Whether an element says it is busy now: `aria-busy` or `aria-busy="true"`, not worked out. */
function isBusy(element) {
  return element.openingElement.attributes.properties.some((p) => {
    if (!ts.isJsxAttribute(p) || p.name.getText() !== "aria-busy") return false;
    const value = p.initializer;
    if (!value) return true;
    if (ts.isStringLiteral(value)) return value.text === "true";
    return ts.isJsxExpression(value) && value.expression?.kind === ts.SyntaxKind.TrueKeyword;
  });
}

/** Whether a person reads words in an element, written there or asked for (`t("…")`). */
function hasWords(element) {
  return element.children.some(
    (child) =>
      (ts.isJsxElement(child) && !hiddenFromSight(child) && hasWords(child)) ||
      (ts.isJsxFragment(child) && hasWords(child)) ||
      (ts.isJsxText(child) && child.text.trim() !== "") ||
      (ts.isJsxExpression(child) &&
        child.expression !== undefined &&
        (ts.isStringLiteralLike(child.expression) ||
          ts.isTemplateExpression(child.expression) ||
          ts.isPropertyAccessExpression(child.expression) ||
          (ts.isCallExpression(child.expression) &&
            child.expression.expression.getText() === "t"))),
  );
}

/** The waiting words one file shows: `{ line, say }`. */
export function waitingIn(file, source) {
  if (!NEAR.test(source) && !source.includes("aria-busy")) return [];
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
    }
    // "Searching…", or words from a pack's messages: whatever they say, a person reads them and waits.
    if (ts.isJsxElement(node) && isBusy(node) && hasWords(node) && !hiddenFromSight(node))
      add(node, "words in an element marked aria-busy are waiting words");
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
