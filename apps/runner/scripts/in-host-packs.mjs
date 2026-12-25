// The packs whose code may run in the host process rather than the sandbox (ADR 2600), and what
// their source must keep to. Read by bundle.mjs, which builds each into the runner and stops the
// build on a fault.
//
// Being on this list turns nothing on: a deployment names the packs it runs in the host in
// COS_IN_HOST_PACKS, and a pack that is on only one of the two runs in the sandbox.
//
// Add a pack when its whole suite passes both ways (`COS_TEST_IN_HOST_PACKS=<id>`, apps/runner's
// tests) and its source has had a security review with this in mind.
import ts from "typescript";

/** Pack ids. */
export const IN_HOST_PACKS = ["deals"];

/** The globals a pack may name: values worked out from their arguments, and nothing that reaches out. */
const GLOBALS = new Set([
  ...["Array", "BigInt", "Boolean", "Date", "Error", "Infinity", "Intl", "JSON", "Map", "Math"],
  ...["NaN", "Number", "Object", "Promise", "RangeError", "RegExp", "Set", "String", "Symbol"],
  ...["TypeError", "Uint8Array", "WeakMap", "WeakSet", "decodeURIComponent"],
  ...["encodeURIComponent", "isFinite", "isNaN", "parseFloat", "parseInt", "undefined"],
]);

/** Ways from any value to a constructor or a prototype, which are the whole process's. */
const REACHING = new Set(["__proto__", "constructor", "prototype"]);
const OBJECT_REACHING = new Set([
  "defineProperties",
  "defineProperty",
  "getPrototypeOf",
  "setPrototypeOf",
]);

/** Exports of the SDK that set something for the whole process. */
const HOST_ONLY_IMPORTS = new Set(["setGlossary"]);

/** Whether an identifier names a value here (not a property, a label or part of a type). */
function readsValue(node) {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent)) return parent.expression === node;
  if (ts.isPropertyAssignment(parent)) return parent.initializer === node;
  if (ts.isBindingElement(parent)) return parent.initializer === node;
  if (
    ts.isMethodDeclaration(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isGetAccessorDeclaration(parent) ||
    ts.isSetAccessorDeclaration(parent) ||
    ts.isEnumMember(parent)
  ) {
    return parent.name !== node;
  }
  return !(
    ts.isImportSpecifier(parent) ||
    ts.isExportSpecifier(parent) ||
    ts.isNamespaceExport(parent) ||
    ts.isMetaProperty(parent) ||
    ts.isLabeledStatement(parent) ||
    ts.isBreakOrContinueStatement(parent)
  );
}

/** The leftmost name of `a.b[c]`. */
function rootOf(node) {
  let at = node;
  while (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) at = at.expression;
  return ts.isIdentifier(at) ? at.text : null;
}

/**
 * What in a pack's source must not run in the host process, as "file:line: message" strings.
 *
 * It holds honest code to what the sandbox gave it: no global that reaches out of the pack, and no
 * change to what every pack and the host share. It is not a wall against code written to get past
 * it; that is what the review is for, and why nobody else's code is ever on the list. State kept in
 * a module is `pnpm lint`'s (scripts/check-module-state.mjs), for every pack.
 */
export function inHostFaults(files) {
  const faults = [];
  for (const [path, text] of Object.entries(files)) {
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const say = (node, message) => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      faults.push(`${path}:${line + 1}: ${message}`);
    };
    // Every name the file declares anywhere. Coarse on purpose: a name that is also a global not
    // on the list (a parameter called `name`) is the file's own.
    const declared = new Set();
    const declare = (node) => {
      const { name } = node;
      if (name && ts.isIdentifier(name) && !ts.isPropertyAccessExpression(node)) {
        if (
          ts.isVariableDeclaration(node) ||
          ts.isParameter(node) ||
          ts.isBindingElement(node) ||
          ts.isFunctionLike(node) ||
          ts.isClassLike(node) ||
          ts.isEnumDeclaration(node) ||
          ts.isImportSpecifier(node) ||
          ts.isImportClause(node) ||
          ts.isNamespaceImport(node)
        ) {
          declared.add(name.text);
        }
      }
      ts.forEachChild(node, declare);
    };
    declare(source);
    const shared = (node) => {
      const root = rootOf(node);
      return root !== null && !declared.has(root) && GLOBALS.has(root);
    };
    const check = (node) => {
      // Types are gone before the code runs.
      if (
        ts.isTypeNode(node) ||
        ts.isTypeParameterDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node)
      ) {
        return;
      }
      if (ts.isImportSpecifier(node)) {
        const name = (node.propertyName ?? node.name).text;
        if (HOST_ONLY_IMPORTS.has(name)) say(node, `imports ${name}, which is the host's to call`);
      } else if (ts.isNamespaceImport(node)) {
        say(node, "imports a whole module as one name; import what it uses by name");
      } else if (node.kind === ts.SyntaxKind.ImportKeyword && ts.isCallExpression(node.parent)) {
        say(node, "loads a module while it runs");
      } else if (ts.isIdentifier(node) && readsValue(node)) {
        if (!declared.has(node.text) && !GLOBALS.has(node.text)) {
          say(node, `uses ${node.text}, which a pack in the host may not`);
        }
      } else if (ts.isBindingElement(node)) {
        const key = node.propertyName ?? node.name;
        if (
          ts.isObjectBindingPattern(node.parent) &&
          (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) &&
          REACHING.has(key.text)
        ) {
          say(node, `reads .${key.text}`);
        }
      } else if (ts.isPropertyAccessExpression(node)) {
        if (REACHING.has(node.name.text)) say(node, `reads .${node.name.text}`);
        if (
          OBJECT_REACHING.has(node.name.text) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === "Object"
        ) {
          say(node, `uses Object.${node.name.text}`);
        }
      } else if (
        ts.isElementAccessExpression(node) &&
        ts.isStringLiteralLike(node.argumentExpression) &&
        REACHING.has(node.argumentExpression.text)
      ) {
        say(node, `reads ["${node.argumentExpression.text}"]`);
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
        shared(node.left)
      ) {
        say(node, `changes ${node.left.getText(source)}, which every pack and the host share`);
      } else if (ts.isDeleteExpression(node) && shared(node.expression)) {
        say(
          node,
          `deletes ${node.expression.getText(source)}, which every pack and the host share`,
        );
      }
      ts.forEachChild(node, check);
    };
    check(source);
  }
  return faults;
}
