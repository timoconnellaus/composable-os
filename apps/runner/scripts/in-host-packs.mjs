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
export const IN_HOST_PACKS = [
  "deals",
  "leads",
  "lifecycle",
  "knowledge",
  "feedback",
  "forms",
  "offers",
];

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

/** Calls of `Object` that change what they are given first. */
const OBJECT_CHANGING = new Set(["assign", "freeze", "preventExtensions", "seal"]);

/** Methods that change the array, map, set or date they are called on. */
const CHANGING = new Set([
  ...["add", "clear", "copyWithin", "delete", "fill", "pop", "push", "reverse", "set", "shift"],
  ...["sort", "splice", "unshift"],
]);

/** Built-ins that are one object of functions: code that hands one on could change it elsewhere. */
const WHOLE = new Set(["Intl", "JSON", "Math"]);

/** Exports of the SDK that set something for the whole process. */
const HOST_ONLY_IMPORTS = new Set(["setGlossary"]);

/** What of `z` is one for the process: its settings, its registry, and the ways to them. */
const Z_SHARED = new Set(["config", "core", "globalRegistry", "locales", "setErrorMap", "util"]);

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

/** `node` without the parentheses and type assertions around it. */
function bare(node) {
  let at = node;
  while (
    ts.isParenthesizedExpression(at) ||
    ts.isAsExpression(at) ||
    ts.isSatisfiesExpression(at) ||
    ts.isNonNullExpression(at) ||
    ts.isTypeAssertionExpression(at)
  ) {
    at = at.expression;
  }
  return at;
}

/** The leftmost identifier of `a.b[c]`. */
function rootOf(node) {
  let at = bare(node);
  while (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) {
    at = bare(at.expression);
  }
  return ts.isIdentifier(at) ? at : null;
}

/** Everything an assignment to `node` changes: itself, or each target of a destructuring. */
function targetsOf(node) {
  const at = bare(node);
  if (ts.isArrayLiteralExpression(at)) return at.elements.flatMap(targetsOf);
  if (ts.isSpreadElement(at)) return targetsOf(at.expression);
  if (ts.isBinaryExpression(at)) return targetsOf(at.left); // `[a = 1] = …`
  if (ts.isObjectLiteralExpression(at)) {
    return at.properties.flatMap((property) => {
      if (ts.isPropertyAssignment(property)) return targetsOf(property.initializer);
      if (ts.isShorthandPropertyAssignment(property)) return [property.name];
      if (ts.isSpreadAssignment(property)) return targetsOf(property.expression);
      return [];
    });
  }
  return [at];
}

/** Whether a name declared in `node` is seen in all of it and nowhere outside. */
function isScope(node) {
  return (
    ts.isSourceFile(node) ||
    ts.isBlock(node) ||
    ts.isFunctionLike(node) ||
    ts.isClassLike(node) ||
    ts.isCatchClause(node) ||
    ts.isCaseBlock(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node)
  );
}

/** The names a file declares, by the scope they are seen in, each with its import if it is one. */
function scopesOf(source) {
  const scopes = new Map();
  const add = (from, name, imported = null) => {
    let scope = from;
    while (!isScope(scope)) scope = scope.parent;
    if (!scopes.has(scope)) scopes.set(scope, new Map());
    scopes.get(scope).set(name.text, imported);
  };
  const declare = (node) => {
    const { name } = node;
    if (ts.isImportSpecifier(node)) {
      const from = node.parent.parent.parent.moduleSpecifier.text;
      add(source, name, { from, name: (node.propertyName ?? name).text });
    } else if (ts.isImportClause(node) && name) {
      add(source, name, { from: node.parent.moduleSpecifier.text, name: "default" });
    } else if (ts.isNamespaceImport(node)) {
      add(source, name, { from: node.parent.parent.moduleSpecifier.text, name: "*" });
    } else if (name && ts.isIdentifier(name)) {
      if (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) {
        add(node.parent, name);
      } else if (ts.isFunctionDeclaration(node) || ts.isEnumDeclaration(node)) {
        add(node.parent, name);
      } else if (ts.isClassDeclaration(node)) {
        add(node.parent, name);
      } else if (ts.isFunctionExpression(node) || ts.isClassExpression(node)) {
        add(node, name);
      }
    }
    ts.forEachChild(node, declare);
  };
  declare(source);
  return scopes;
}

/**
 * What in a pack's source must not run in the host process, as "file:line: message" strings.
 *
 * It holds honest code to what the sandbox gave it: no global that reaches out of the pack, and no
 * change to what every pack and the host share (the built-ins, the SDK and its `z`). It reads names
 * and does not follow values, so a shared object kept under another name, or changed by a function
 * it is handed to, passes. It is not a wall against code written to get past it; that is what the
 * review is for, and why nobody else's code is ever on the list. State kept in a module is
 * `pnpm lint`'s (scripts/check-module-state.mjs), for every pack.
 */
export function inHostFaults(files) {
  const faults = [];
  for (const [path, text] of Object.entries(files)) {
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const say = (node, message) => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      faults.push(`${path}:${line + 1}: ${message}`);
    };
    const scopes = scopesOf(source);
    /** What an identifier names: "own", an import from outside the pack, or null for a global. */
    const named = (node) => {
      for (let at = node.parent; at; at = at.parent) {
        const names = scopes.get(at);
        if (!names?.has(node.text)) continue;
        const imported = names.get(node.text);
        return imported && !imported.from.startsWith(".") ? imported : "own";
      }
      return null;
    };
    const isGlobal = (node, name) =>
      ts.isIdentifier(node) && node.text === name && named(node) === null;
    const isZ = (node) => {
      const at = bare(node);
      return ts.isIdentifier(at) && named(at)?.name === "z";
    };
    const shared = (node) => {
      const root = rootOf(node);
      if (!root) return false;
      const what = named(root);
      return what === null ? GLOBALS.has(root.text) : what !== "own";
    };
    const changes = (node) => {
      for (const target of targetsOf(node)) {
        if (shared(target)) {
          say(node, `changes ${target.getText(source)}, which every pack and the host share`);
        }
      }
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
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        if (!node.moduleSpecifier.text.startsWith(".")) {
          say(node, "passes on another module's exports; import what it uses by name");
        } else if (node.exportClause && ts.isNamespaceExport(node.exportClause)) {
          say(node, "exports a whole module as one name");
        }
      } else if (node.kind === ts.SyntaxKind.ImportKeyword && ts.isCallExpression(node.parent)) {
        say(node, "loads a module while it runs");
      } else if (ts.isIdentifier(node) && readsValue(node)) {
        const what = named(node);
        const { parent } = node;
        const reads = ts.isPropertyAccessExpression(parent) && parent.expression === node;
        if (what === null && !GLOBALS.has(node.text)) {
          say(node, `uses ${node.text}, which a pack in the host may not`);
        } else if (!reads && what === null && WHOLE.has(node.text)) {
          say(node, `hands on ${node.text}, which every pack and the host share`);
        } else if (!reads && what?.name === "z") {
          say(node, `hands on ${node.text}, which every pack and the host share`);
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
        if (OBJECT_REACHING.has(node.name.text) && isGlobal(bare(node.expression), "Object")) {
          say(node, `uses Object.${node.name.text}`);
        }
        if (Z_SHARED.has(node.name.text) && isZ(node.expression)) {
          say(node, `uses z.${node.name.text}, which every pack and the host share`);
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
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      ) {
        changes(node.left);
      } else if (
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
        (node.operator === ts.SyntaxKind.PlusPlusToken ||
          node.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        changes(node.operand);
      } else if (
        (ts.isForOfStatement(node) || ts.isForInStatement(node)) &&
        !ts.isVariableDeclarationList(node.initializer)
      ) {
        changes(node.initializer);
      } else if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(bare(node.expression))
      ) {
        const { expression: on, name } = bare(node.expression);
        const [first] = node.arguments;
        if (OBJECT_CHANGING.has(name.text) && isGlobal(bare(on), "Object")) {
          if (first && shared(first)) changes(first);
        } else if (CHANGING.has(name.text) && shared(on) && !isZ(on)) {
          changes(on);
        }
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
