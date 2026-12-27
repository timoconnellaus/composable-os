// The repository's own records keep their shape: what other files, tools and people find them by.
// No packages needed: the Documents job in CI runs this rule without an install.
import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const why = "These are found by their number, name or shape, so fix the record itself.";

/** Decision records: one number each, the title's number the file's, and a status. */
export function decisionRecords(records) {
  const found = [];
  const byNumber = new Map();
  for (const [file, text] of records) {
    const number = /\/(\d{4})-[^/]+\.md$/.exec(file)?.[1];
    if (!number) continue;
    if (byNumber.has(number))
      found.push({
        file,
        line: 1,
        say: `has the number of ${byNumber.get(number)}: take a free one`,
      });
    byNumber.set(number, file);
    const title = /^# .*$/m.exec(text)?.[0] ?? "";
    if (!title.includes(number))
      found.push({ file, line: 1, say: `its title doesn't say ADR ${number}` });
    if (!/^(?:[-*] )?\**Status\b/im.test(text))
      found.push({ file, line: 1, say: "has no Status line" });
  }
  return found;
}

const PARTS = ["Rule", "Why", "Check", "Source"];

/** docs/ui-rules.md: U1, U2, … in order (a retired one leaves a gap), each with its parts. Code and corrections cite them. */
export function uiRules(file, text) {
  const found = [];
  const lines = text.split("\n");
  const heads = lines.flatMap((l, i) => (/^### U\d+\. /.test(l) ? [i] : []));
  heads.forEach((at, i) => {
    const number = Number(/U(\d+)/.exec(lines[at])[1]);
    const before = i ? Number(/U(\d+)/.exec(lines[heads[i - 1]])[1]) : 0;
    if (number <= before)
      found.push({
        file,
        line: at + 1,
        say: `is U${number} after U${before}: rules are numbered in order and a number is never reused`,
      });
    const body = lines.slice(at, heads[i + 1] ?? lines.length).join("\n");
    for (const part of PARTS)
      if (!body.includes(`**${part}:**`))
        found.push({ file, line: at + 1, say: `U${number} has no ${part}` });
  });
  return found;
}

const STATUS = ["done", "open", "not checked"];

/** A correction the owner gave on a mock-up: every design is compared with its lesson. */
export function correction(file, text) {
  let one;
  try {
    one = JSON.parse(text);
  } catch {
    return [{ file, line: 1, say: "is not JSON" }];
  }
  const missing = ["given", "product", "wrong", "lesson", "status", "where"].filter(
    (key) => typeof one[key] !== "string" || !one[key].trim(),
  );
  const found = missing.map((key) => ({ file, line: 1, say: `has no ${key}` }));
  if (one.status && !STATUS.includes(one.status))
    found.push({ file, line: 1, say: `its status is one of ${STATUS.join(", ")}` });
  return found;
}

/** A pack's folder, package and id are one name: `packs/<id>/`, `@composable-os/pack-<id>`. */
export function packName(id, packageJson, indexTs) {
  const found = [];
  const name = JSON.parse(packageJson).name;
  if (name !== `@composable-os/pack-${id}`)
    found.push({
      file: `packs/${id}/package.json`,
      line: 1,
      say: `is named ${name}: a pack's package is @composable-os/pack-${id}`,
    });
  const own = /^ {2}id: "([^"]+)"/m.exec(indexTs)?.[1];
  if (own && own !== id)
    found.push({
      file: `packs/${id}/index.ts`,
      line: 1,
      say: `has the id ${own}: it is its folder's name`,
    });
  return found;
}

/** Files that never belong here, with where they do. */
export const NEVER = [
  [
    /\.(?:keystore|jks|p12|p8|pfx|pem|mobileprovision)$/i,
    "is a signing file: it is never committed",
  ],
  [/(?:^|\/)\.dev\.vars$/, "holds secrets: it is never committed"],
  [
    /\.(?:tf|tofu|tfvars|hcl)$/i,
    "is infrastructure code: it lives in the private operations repository (ADR 1310)",
  ],
  [
    /(?:^|\/)(?:\.eslintrc[^/]*|eslint\.config\.[^/]+|\.prettierrc[^/]*|prettier\.config\.[^/]+)$/,
    "sets up a second linter or formatter: Biome is the only one (ADR 0013)",
  ],
];

export function find({ root, files, read }) {
  const found = [
    ...decisionRecords(
      files.filter((f) => /^docs\/adr\/\d{4}-.*\.md$/.test(f)).map((f) => [f, read(f)]),
    ),
    ...uiRules("docs/ui-rules.md", read("docs/ui-rules.md")),
    ...files
      .filter((f) => /^\.kim\/design-rules\/corrections\/.*\.json$/.test(f))
      .flatMap((f) => correction(f, read(f))),
  ];
  const has = new Set(files);
  for (const id of readdirSync(join(root, "packs")))
    if (has.has(`packs/${id}/package.json`) && has.has(`packs/${id}/index.ts`))
      found.push(...packName(id, read(`packs/${id}/package.json`), read(`packs/${id}/index.ts`)));
  // A skill is found from skills/README.md by a person and from .claude/skills by an agent.
  const readme = read("skills/README.md");
  for (const file of files) {
    const skill = /^skills\/([^/]+)\/SKILL\.md$/.exec(file)?.[1];
    if (!skill) continue;
    if (!readme.includes(`](${skill}/SKILL.md)`))
      found.push({ file, line: 1, say: "is not in the table of skills/README.md" });
    if (
      !lstatSync(join(root, ".claude/skills", skill), { throwIfNoEntry: false })?.isSymbolicLink()
    )
      found.push({ file, line: 1, say: `has no link at .claude/skills/${skill}` });
  }
  for (const file of files)
    for (const [shape, say] of NEVER) if (shape.test(file)) found.push({ file, line: 1, say });
  for (const file of files.filter((f) => /(?:^|\/)package\.json$/.test(f) && !/fixtures/.test(f))) {
    const { dependencies, devDependencies } = JSON.parse(read(file));
    for (const name of Object.keys({ ...dependencies, ...devDependencies }))
      if (/^(?:eslint|prettier)$|^(?:@[\w-]+\/)?eslint-|^prettier-/.test(name))
        found.push({
          file,
          line: 1,
          say: `depends on ${name}: Biome is the only linter and formatter (ADR 0013)`,
        });
  }
  return found;
}
