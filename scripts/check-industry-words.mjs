import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const WORDS =
  /\b(coach(?:es|ing|ed)?|gyms?|members?(?!\s+of\s+staff)|TAFE|tradies?|tradesperson|plumbers?|electricians?|crews?|vans?|workouts?|trainers?|athletes?|patients?|students?|classes|class)\b/gi;
export function scan(file, source) {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const out = [];
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    let text = null;
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n)) text = n.text;
    else if (
      n.kind === ts.SyntaxKind.TemplateHead ||
      n.kind === ts.SyntaxKind.TemplateMiddle ||
      n.kind === ts.SyntaxKind.TemplateTail
    )
      text = n.text;
    if (text !== null) {
      const p = n.parent;
      const key =
        (ts.isPropertyAssignment(p) && p.name === n) ||
        ts.isElementAccessExpression(p) ||
        ts.isLiteralTypeNode(p);
      const id = /^[a-z0-9][\w.:/-]*$/.test(text.trim());
      const cls = ts.isJsxAttribute(p) && /className|key|data-|name$|id$/i.test(p.name.getText());
      if (!key && !id && !cls && !/\b(SELECT|JOIN|FROM rec_)\b/.test(text)) {
        const t = text.replace(/\{[A-Za-z_]\w*\}/g, "{}").replace(/\{[tT]erm:\w+\}/g, "");
        const m = [...t.matchAll(WORDS)].map((x) => x[0].toLowerCase());
        if (m.length)
          out.push({
            line: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1,
            words: m,
            text: text.trim().replace(/\s+/g, " "),
          });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
function walk(d, o) {
  for (const e of readdirSync(d)) {
    if (e === "node_modules" || e === "dist" || e === "test" || e.startsWith(".")) continue;
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p, o);
    else if (/\.(ts|tsx)$/.test(e) && !/\.(test|spec)\./.test(e)) o.push(p);
  }
  return o;
}
for (const dir of process.argv.slice(2))
  for (const f of walk(join(root, dir), []))
    for (const x of scan(f, readFileSync(f, "utf8")))
      console.log(`${relative(root, f)}:${x.line}\t${x.words.join(",")}\t${x.text}`);
