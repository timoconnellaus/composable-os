#!/usr/bin/env node
// Moves tests that run raw SQL through D1 (`env.DB.prepare(…)`, `env.DB.batch(…)`) onto
// `rawSql`, the test helper that runs it through whichever handle the test run has (stage 67 step
// 4, docs/stages/67-postgres.md). Kept and re-run on every merge of main into the postgres branch,
// since main keeps adding tests until the switch. Safe to run again: a file already moved has
// nothing left to change.
//
//   node scripts/postgres-fixtures-codemod.mjs [--dry-run] [--report] [<dir> <helper>]
//
// <dir> defaults to packages/core/test and <helper> (the module exporting rawSql) to
// packages/core/test/database.ts. What it cannot move safely it leaves on env.DB and lists, by
// file and line, with why. --report also counts, by form, the SQL strings given to rawSql that use
// a SQLite-only form (what stage 67 step 5 has to change). Changed files are formatted with Biome.
//
//   env.DB.prepare(S).bind(A).run()      -> rawSql.run(S, A)        ({ changes } in place of D1Result)
//   env.DB.prepare(S).bind(A).first<T>() -> rawSql.first<T>(S, A)   (the same row or null)
//   env.DB.prepare(S).bind(A).all<T>()   -> rawSql.all<T>(S, A)     (the rows, not { results }):
//     const { results } = await …         -> const results = await …
//     (await …).results                   -> (await …)
//     const r = await …; r.results        -> const r = await …; r   (only when every use is .results)
//   env.DB.prepare(S).bind(A)            -> rawSql.statement(S, A)
//   env.DB.batch(statements)             -> rawSql.batch(statements)
//   const s: D1PreparedStatement[]       -> const s: RawStatement[]
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(join(root, "package.json"))("typescript");

const flags = process.argv.slice(2).filter((arg) => arg.startsWith("--"));
const positional = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const dryRun = flags.includes("--dry-run");
const report = flags.includes("--report");
const dir = resolve(root, positional[0] ?? "packages/core/test");
const helper = resolve(root, positional[1] ?? "packages/core/test/database.ts");
const NAME = "rawSql";

const isEnvDb = (node) => node.getText() === "env.DB";

/** `env.DB.<method>` as a call's callee. */
function envDbCall(node, method) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === method &&
    isEnvDb(node.expression.expression)
  );
}

/** The calls chained on `call`: [{ name, call }] in order. */
function chainOf(call) {
  const chain = [];
  let cur = call;
  for (;;) {
    const access = cur.parent;
    if (
      ts.isPropertyAccessExpression(access) &&
      access.expression === cur &&
      ts.isCallExpression(access.parent) &&
      access.parent.expression === access
    ) {
      chain.push({ name: access.name.text, call: access.parent });
      cur = access.parent;
    } else break;
  }
  return chain;
}

/** The block (or file) a declaration's names are visible in. */
function scopeOf(node) {
  let cur = node.parent;
  while (cur && !ts.isBlock(cur) && !ts.isSourceFile(cur) && !ts.isModuleBlock(cur))
    cur = cur.parent;
  return cur;
}

/** Identifiers in `scope` that read the variable `name` (not property names or keys). */
function referencesOf(scope, name, declaration, declared = 1) {
  const refs = [];
  let declarations = 0;
  const visit = (node) => {
    if (ts.isIdentifier(node) && node.text === name) {
      const p = node.parent;
      const isName =
        (ts.isPropertyAccessExpression(p) && p.name === node) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        (ts.isMethodDeclaration(p) && p.name === node) ||
        (ts.isPropertySignature(p) && p.name === node) ||
        (ts.isBindingElement(p) && p.propertyName === node);
      const declares =
        (ts.isVariableDeclaration(p) ||
          ts.isParameter(p) ||
          ts.isBindingElement(p) ||
          ts.isFunctionDeclaration(p)) &&
        p.name === node;
      if (declares) declarations += 1;
      else if (!isName && node !== declaration) refs.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(scope);
  return declarations === declared ? refs : null;
}

function transform(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const groups = [];
  const left = [];
  let moved = 0;
  const line = (node) => sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const edit = (node, next) => ({ start: node.getStart(), end: node.getEnd(), text: next });

  const visit = (node) => {
    if (envDbCall(node, "batch")) {
      groups.push([
        { start: node.expression.getStart(), end: node.expression.getEnd(), text: `${NAME}.batch` },
      ]);
      moved += 1;
    }
    if (envDbCall(node, "prepare")) {
      const chain = chainOf(node);
      let i = 0;
      const args = [...node.arguments];
      if (chain[0]?.name === "bind") {
        args.push(...chain[0].call.arguments);
        i = 1;
      }
      const terminal = chain[i];
      const argText = args.map((a) => a.getText()).join(", ");
      const why = (reason) => left.push(`${relative(root, file)}:${line(node)}: ${reason}`);
      if (!terminal) {
        const last = i === 1 ? chain[0].call : node;
        if (i === 0 && ts.isVariableDeclaration(node.parent)) {
          why("a statement prepared once and bound later (write a function that makes it)");
        } else {
          groups.push([edit(last, `${NAME}.statement(${argText})`)]);
          moved += 1;
        }
      } else if (!["run", "first", "all"].includes(terminal.name)) {
        why(`.${terminal.name}() has no rawSql form`);
      } else if (terminal.call.arguments.length > 0) {
        why(`.${terminal.name}(…) with arguments has no rawSql form`);
      } else {
        const types = terminal.call.typeArguments
          ? `<${terminal.call.typeArguments.map((t) => t.getText()).join(", ")}>`
          : "";
        const next = `${NAME}.${terminal.name}${types}(${argText})`;
        const meta = terminal.name === "run" ? readsMeta(terminal.call) : null;
        if (meta) why(meta);
        else if (terminal.name !== "all") {
          groups.push([edit(terminal.call, next)]);
          moved += 1;
        } else {
          const group = allResults(terminal.call, next);
          if (typeof group === "string") why(group);
          else {
            groups.push(group);
            moved += 1;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  /** Why `run`'s result cannot change shape here: the code reads D1's `meta` from it. */
  function readsMeta(call) {
    let use = call;
    while (
      ts.isPropertyAccessExpression(use.parent) &&
      ["then", "catch"].includes(use.parent.name.text) &&
      ts.isCallExpression(use.parent.parent)
    ) {
      use = use.parent.parent;
    }
    if (use !== call && /\.meta\b/.test(use.getText()))
      return ".run() result's D1 meta read in a .then";
    const awaited = ts.isAwaitExpression(use.parent) ? use.parent : null;
    if (!awaited) return null;
    let p = awaited.parent;
    while (ts.isParenthesizedExpression(p)) p = p.parent;
    if (ts.isPropertyAccessExpression(p) && p.name.text === "meta")
      return ".run() result's D1 meta read";
    if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) {
      const refs = referencesOf(scopeOf(p), p.name.text, p.name);
      if (!refs) return `.run() result ${p.name.text} is declared twice in its scope`;
      if (
        refs.some(
          (ref) => ts.isPropertyAccessExpression(ref.parent) && ref.parent.name.text === "meta",
        )
      ) {
        return ".run() result's D1 meta read";
      }
    }
    return null;
  }

  /** The edits that make the code read `all`'s rows where it read D1's `{ results }`. */
  function allResults(call, next) {
    const awaited = call.parent;
    if (!ts.isAwaitExpression(awaited))
      return ".all() not awaited where it is called (a .then, or passed on)";
    const use = awaited.parent;
    if (ts.isVariableDeclaration(use) && use.initializer === awaited) {
      if (use.type) return ".all() result given a type";
      if (ts.isObjectBindingPattern(use.name)) {
        const [element, ...rest] = use.name.elements;
        const key = element?.propertyName?.getText() ?? element?.name.getText();
        if (rest.length > 0 || key !== "results" || element.dotDotDotToken || element.initializer) {
          return ".all() destructured into more than results";
        }
        return [edit(use.name, element.name.getText()), edit(call, next)];
      }
      if (ts.isIdentifier(use.name)) {
        const refs = referencesOf(scopeOf(use), use.name.text, use.name);
        if (!refs) return `.all() result ${use.name.text} is declared twice in its scope`;
        const edits = [edit(call, next)];
        for (const ref of refs) {
          const access = ref.parent;
          if (
            !ts.isPropertyAccessExpression(access) ||
            access.expression !== ref ||
            access.name.text !== "results"
          ) {
            return `.all() result ${use.name.text} is read other than as .results`;
          }
          edits.push(edit(access, ref.text));
        }
        return edits;
      }
    }
    if (ts.isParenthesizedExpression(use)) {
      const access = use.parent;
      if (
        ts.isPropertyAccessExpression(access) &&
        access.expression === use &&
        access.name.text === "results"
      ) {
        return [edit(access, `(await ${next})`)];
      }
    }
    return ".all() result read other than as .results";
  }

  visit(sf);

  // D1PreparedStatement[] annotations of the arrays of statements given to a batch.
  const types = [];
  const visitTypes = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      node.type &&
      node.type.getText() === "D1PreparedStatement[]" &&
      node.initializer?.getText() === "[]"
    ) {
      types.push([edit(node.type, "RawStatement[]")]);
    }
    ts.forEachChild(node, visitTypes);
  };
  visitTypes(sf);

  // Outermost edits first; a group overlapping one already taken waits for the next pass.
  const taken = [];
  const overlaps = (a, b) => a.start < b.end && b.start < a.end;
  for (const group of [...groups, ...types]) {
    if (group.some((e) => taken.some((t) => overlaps(e, t)))) continue;
    taken.push(...group);
  }
  let out = text;
  for (const e of taken.sort((a, b) => b.start - a.start))
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return { out, moved, left, more: taken.length < groups.flat().length + types.flat().length };
}

/** Adds `rawSql` (and `type RawStatement`) to the helper's import and drops an unused `env`. */
function fixImports(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  let spec = relative(dirname(file), helper).replaceAll("\\", "/");
  if (!spec.startsWith(".")) spec = `./${spec}`;
  const wanted = [];
  const imports = sf.statements.filter(ts.isImportDeclaration);
  const named = (decl) => decl.importClause?.namedBindings?.elements ?? [];
  const imported = (name) => imports.some((d) => named(d).some((e) => e.name.text === name));
  if (text.includes(`${NAME}.`) && !imported(NAME)) wanted.push(NAME);
  if (/\bRawStatement\b/.test(text) && !imported("RawStatement")) wanted.push("type RawStatement");
  const edits = [];
  if (wanted.length > 0) {
    if (new RegExp(`\\b(const|let|var|function)\\s+${NAME}\\b`).test(text)) {
      throw new Error(`${relative(root, file)} declares its own ${NAME}`);
    }
    const from = imports.find(
      (d) =>
        d.moduleSpecifier.text === spec &&
        d.importClause?.namedBindings &&
        ts.isNamedImports(d.importClause.namedBindings) &&
        !d.importClause.isTypeOnly,
    );
    if (from) {
      const list = from.importClause.namedBindings;
      edits.push({
        start: list.getEnd() - 1,
        end: list.getEnd() - 1,
        text: `, ${wanted.join(", ")} `,
      });
    } else {
      const after = imports.at(-1);
      const at = after ? after.getEnd() : 0;
      edits.push({
        start: at,
        end: at,
        text: `\nimport { ${wanted.join(", ")} } from "${spec}";${after ? "" : "\n"}`,
      });
    }
  }
  // `env` from cloudflare:workers (or cloudflare:test), once nothing reads it.
  const workers = imports.find((d) =>
    ["cloudflare:workers", "cloudflare:test"].includes(d.moduleSpecifier.text),
  );
  const envSpecifier = workers && named(workers).find((e) => e.name.text === "env");
  if (envSpecifier) {
    const reads = sf.statements
      .filter((s) => s !== workers)
      .some((s) => (referencesOf(s, "env", null, 0) ?? [null]).length > 0);
    if (!reads) {
      if (named(workers).length === 1 && !workers.importClause.name) {
        // From the import itself, not its full start: the comments above it (a file's header) stay.
        const end = text[workers.getEnd()] === "\n" ? workers.getEnd() + 1 : workers.getEnd();
        edits.push({ start: workers.getStart(), end, text: "" });
      } else {
        edits.push({ start: envSpecifier.getStart(), end: envSpecifier.getEnd(), text: "" });
      }
    }
  }
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start))
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

// SQLite-only forms, for --report: what step 5 has to change in the SQL the tests give rawSql.
const FORMS = [
  ["json_extract", /\bjson_extract\s*\(/gi],
  ["json_each / json_tree", /\bjson_(each|tree)\s*\(/gi],
  ["json_group_array / json_group_object", /\bjson_group_(array|object)\s*\(/gi],
  ["json_object / json_array", /\bjson_(object|array)\s*\(/gi],
  [
    "json_set / json_insert / json_replace / json_remove / json_patch",
    /\bjson_(set|insert|replace|remove|patch)\s*\(/gi,
  ],
  ["json_valid / json_type / json_array_length", /\bjson_(valid|type|array_length)\s*\(/gi],
  ["json(…)", /(?<![\w.])json\s*\(/gi],
  ["strftime", /\bstrftime\s*\(/gi],
  ["julianday", /\bjulianday\s*\(/gi],
  [
    "date(…) / datetime(…) / time(…) / unixepoch(…)",
    /(?<![\w.])(date|datetime|time|unixepoch)\s*\(/gi,
  ],
  ["INSERT OR IGNORE", /\bINSERT\s+OR\s+IGNORE\b/gi],
  ["INSERT OR REPLACE / REPLACE INTO", /\b(INSERT\s+OR\s+REPLACE|^\s*REPLACE\s+INTO)\b/gim],
  ["COLLATE NOCASE", /\bCOLLATE\s+NOCASE\b/gi],
  ["GLOB", /\bGLOB\b/gi],
  ["changes() / last_insert_rowid()", /\b(changes|last_insert_rowid|total_changes)\s*\(/gi],
  [
    "sqlite_master / sqlite_schema / PRAGMA",
    /\b(sqlite_master|sqlite_schema|sqlite_sequence|PRAGMA)\b/gi,
  ],
  ["rowid", /\b_?rowid_?\b/gi],
  ["MATCH / bm25 / snippet (FTS5)", /\b(MATCH|bm25|snippet|highlight)\b/gi],
  [
    "ifnull / iif / instr / printf / group_concat / total / typeof",
    /\b(ifnull|iif|instr|printf|group_concat|total|typeof|hex|randomblob|zeroblob)\s*\(/gi,
  ],
  ["CREATE TRIGGER / RAISE(…)", /\b(CREATE\s+TRIGGER|RAISE\s*\()/gi],
  ["a 0 or 1 compared or set (a boolean, maybe)", /(=|<>|!=|\bIS)\s*[01]\b(?!\s*[.\d])/gi],
  ["?NNN placeholders", /\?\d+/g],
];

function sqlForms(file, text, counts) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.getText() === NAME &&
      ["run", "first", "all", "statement"].includes(node.expression.name.text)
    ) {
      const first = node.arguments[0];
      counts.strings += 1;
      if (
        !first ||
        !(
          ts.isStringLiteral(first) ||
          ts.isNoSubstitutionTemplateLiteral(first) ||
          ts.isTemplateExpression(first)
        )
      ) {
        counts.notLiteral += 1;
      } else {
        const sql = first.getText();
        let any = false;
        for (const [form, re] of FORMS) {
          const n = sql.match(re)?.length ?? 0;
          if (n > 0) {
            counts.forms[form] ??= { strings: 0, uses: 0 };
            counts.forms[form].strings += 1;
            counts.forms[form].uses += n;
            if (form !== "?NNN placeholders") any = true;
          }
        }
        if (any) counts.withAny += 1;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const files = readdirSync(dir, { recursive: true })
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
  .map((f) => join(dir, f))
  .filter((f) => f !== helper && !f.includes(`${join(dir, "postgres")}/`));

let changed = 0;
let movedTotal = 0;
const leftAll = [];
const counts = { strings: 0, notLiteral: 0, withAny: 0, forms: {} };
const touched = [];
for (const file of files) {
  const before = readFileSync(file, "utf8");
  let text = before;
  if (/env\.DB\.(prepare|batch)\(/.test(text)) {
    let left = [];
    for (let pass = 0; pass < 10; pass++) {
      const result = transform(file, text);
      text = result.out;
      movedTotal += result.moved;
      left = result.left;
      if (!result.more) break;
    }
    text = fixImports(file, text);
    leftAll.push(...left);
  }
  if (text !== before) {
    changed += 1;
    touched.push(file);
    if (!dryRun) writeFileSync(file, text);
  }
  if (report) sqlForms(file, text, counts);
}

if (!dryRun && touched.length > 0) {
  const biome = spawnSync(
    "pnpm",
    ["exec", "biome", "check", "--write", ...touched.map((f) => relative(root, f))],
    {
      cwd: root,
      stdio: "inherit",
    },
  );
  if (biome.status !== 0) console.error("biome check --write did not finish clean; see above");
}

console.log(
  `${dryRun ? "would change" : "changed"} ${changed} files, ${movedTotal} calls moved onto ${NAME}`,
);
if (leftAll.length > 0) {
  console.log(`left on env.DB (${leftAll.length}), move by hand:`);
  for (const l of leftAll) console.log(`  ${l}`);
}
if (report) {
  console.log(
    `\nSQL given to ${NAME}: ${counts.strings} calls, ${counts.notLiteral} not a literal string, ${counts.withAny} with a SQLite-only form`,
  );
  for (const [form, n] of Object.entries(counts.forms).sort(
    (a, b) => b[1].strings - a[1].strings,
  )) {
    console.log(`  ${form}: ${n.strings} strings, ${n.uses} uses`);
  }
}
