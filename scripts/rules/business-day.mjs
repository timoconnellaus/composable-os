// "Today" is the business's day (ADR 1745). The first ten characters of an instant are its day in
// UTC: in Sydney that is yesterday until ten or eleven in the morning.
import ts from "typescript";

export const why =
  "Take the day in the business's time zone: `localDay` (packages/core/src/time/local.ts) in the host, `businessDay(ctx)` in a pack's tools, `todayIn(zone)` (packages/sdk/src/display.ts) on a screen (ADR 1745). Where the day in UTC is really meant (a counter's key), say why on the line or the one above: `// utc-day: <why>`.";

const CODE = /^(?:packages|apps)\/[\w-]+\/src\/|^(?:packs|blocks|products|templates)\//;
const NOT_READ =
  /(?:^|\/)(?:test|tests|testing|e2e|demo|scenarios|previews|generated)\/|\.(?:test|spec|d)\.tsx?$/;
const NOW =
  /^(?:(?:[\w$]+\.)*now(?:\(\))?(?:\.toISOString\(\))?|nowIso\(\)|new Date\((?:Date\.now\(\)|(?:[\w$]+\.)*now)?\)\.toISOString\(\))$/;

export function utcDaysIn(file, source) {
  if (!/\.(?:slice|substring|substr)\(0, ?10\)|\.split\(["']T["']\)/.test(source)) return [];
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const lines = source.split("\n");
  const found = [];
  /** Itself a value of a template: a part of a once-a-day key or a file's name. Not in a query. */
  const inKey = (node) => {
    let at = node.parent;
    while (ts.isParenthesizedExpression(at)) at = at.parent;
    return ts.isTemplateSpan(at) && !ts.isTaggedTemplateExpression(at.parent.parent);
  };
  /** `now.split("T")[1]` is the time. */
  const isTime = (node) =>
    node.expression.name.text === "split" &&
    ts.isElementAccessExpression(node.parent) &&
    node.parent.argumentExpression.getText() !== "0";
  /** `….slice(0, 10)` and the like, or `….split("T")`, whose first part is the same. */
  const cutsTheDay = (node) => {
    const args = node.arguments.map((a) => a.getText()).join();
    return /^(?:slice|substring|substr)$/.test(node.expression.name.text)
      ? args === "0,10"
      : node.expression.name.text === "split" && /^["']T["']$/.test(args);
  };
  const bare = (node) => (ts.isParenthesizedExpression(node) ? bare(node.expression) : node);
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      cutsTheDay(node) &&
      NOW.test(bare(node.expression.expression).getText()) &&
      !inKey(node) &&
      !isTime(node)
    ) {
      const line = tree.getLineAndCharacterOfPosition(node.expression.name.getStart()).line;
      const marked =
        /\/\/ utc-day: \S/.test(lines[line]) || /^\s*\/\/ utc-day: \S/.test(lines[line - 1] ?? "");
      if (!marked) found.push({ line: line + 1, say: `${node.getText()} is the day in UTC` });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

export function find({ files, read }) {
  return files
    .filter((file) => /\.tsx?$/.test(file) && CODE.test(file) && !NOT_READ.test(file))
    .flatMap((file) => utcDaysIn(file, read(file)).map((one) => ({ file, ...one })));
}
