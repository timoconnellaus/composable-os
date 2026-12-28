// The order a feature is built in (ADR 2910): a PRD the owner agreed, then the screens, then the
// spec and the build. A PRD names its epic; whether that issue is one is asked of GitHub in
// scripts/work-tracking.mjs. This holds what a machine can judge of it: a spec marked ready to build names
// its agreed PRD and its agreed mockups, and each mockup was compared with the design rules and
// corrections as it stands now (`kim compare`).
// No packages needed: the Documents job in CI runs this rule without an install.
import { createHash } from "node:crypto";
import { isSpecFile } from "../stage-status.mjs";

export const why =
  "A feature goes PRD, screens, back end, deploy (AGENTS.md, How a feature is built; ADR 2910). A PRD's header has `Epic: #N` and `Status:` (skills/write-prd). A spec's header has the lines `PRD:`, `Screens:` and `Status:` (CONTRIBUTING.md, Working in parallel).";

/** The day this began: a spec agreed earlier is built as it was agreed. */
export const BEGAN = "2026-12-29";

/** Whether agreed PRDs may be in this public repository. Only the owner changes it (ADR 2910). */
export const PRDS_PUBLIC = false;

const REASON = /^not needed: \S+(?:\s+\S+){2,}/i;
const AGREED = /\bagreed \(owner, \d{4}-\d{2}-\d{2}\)/;

/** A document's `<name>:` line above its first section, with the lines it wraps onto. */
export function headerLine(text, name) {
  const head = text.split(/^## /m)[0].split("\n");
  const at = head.findIndex((line) => line.startsWith(`${name}:`));
  if (at === -1) return null;
  let end = at + 1;
  while (end < head.length && head[end].trim() && !/^[A-Z][\w ]*:/.test(head[end])) end++;
  return {
    line: at + 1,
    text: head
      .slice(at, end)
      .join(" ")
      .slice(name.length + 1)
      .trim(),
  };
}

/** A PRD: its title, its epic, and whether the owner agreed it. */
export function prd(file, text) {
  const found = [];
  if (!/^# PRD: \S/.test(text))
    found.push({ file, line: 1, say: 'its title is not "# PRD: Name"' });
  const epic = headerLine(text, "Epic");
  if (!/^#\d+$/.test(epic?.text ?? ""))
    found.push({
      file,
      line: epic?.line ?? 1,
      say: "names no epic: `Epic: #12`, its issue on GitHub",
    });
  const status = headerLine(text, "Status");
  if (!/^\*\*(?:draft, not agreed|PRD agreed \(owner, \d{4}-\d{2}-\d{2}\))\*\*/.test(status?.text))
    found.push({
      file,
      line: status?.line ?? 1,
      say: 'its status is "Status: **draft, not agreed**" or "Status: **PRD agreed (owner, YYYY-MM-DD)**"',
    });
  return found;
}

/** A stage spec that says it is ready to build. `read` gives a file's text, or null when it isn't there. */
export function spec(file, text, read) {
  const status = headerLine(text, "Status");
  if (!status)
    return [{ file, line: 1, say: "has no Status line above its first section, such as proposed" }];
  if (/^\*\*(?:draft|proposed)\b/i.test(status.text)) return [];
  const said = /\bspec agreed\b(.*)/i.exec(status.text)?.[1];
  if (said === undefined) return [];
  const day = /\d{4}-\d{2}-\d{2}/.exec(said)?.[0];
  if (!day) return [{ file, line: status.line, say: "say when: spec agreed (owner, YYYY-MM-DD)" }];
  if (day < BEGAN) return [];

  const found = [];
  const from = headerLine(text, "PRD");
  const at = from?.line ?? status.line;
  const prds = [...(from?.text ?? "").matchAll(/\]\((?:\.\.\/prds\/)([\w-]+\.md)/g)];
  // A PRD kept out of the public repo: the pull request's check asks GitHub whether it is agreed.
  const byEpic = /^epic #\d+$/.test(from?.text ?? "");
  if (!prds.length && !byEpic && !REASON.test(from?.text ?? ""))
    found.push({
      file,
      line: at,
      say: "is agreed and names no PRD: `PRD: [Name](../prds/name.md)`, `PRD: epic #12`, or `PRD: not needed: <why>`",
    });
  for (const [, name] of prds) {
    const agreed = headerLine(read(`docs/prds/${name}`) ?? "", "Status")?.text;
    if (!agreed?.startsWith("**PRD agreed (owner, "))
      found.push({
        file,
        line: at,
        say: `docs/prds/${name} is not there, or the owner has not agreed it`,
      });
  }

  const screens = headerLine(text, "Screens");
  const line = screens?.line ?? status.line;
  const named = screens?.text ?? "";
  if (REASON.test(named)) return found;
  const mockups = new Set(
    [...named.matchAll(/\.kim\/mockups\/([\w./-]+)\.html/g)].map((match) => match[1]),
  );
  if (!mockups.size || !AGREED.test(named))
    found.push({
      file,
      line,
      say: "is agreed and names no agreed screens: `Screens: .kim/mockups/<page>.html, agreed (owner, YYYY-MM-DD)`, or `Screens: not needed: <why>`",
    });
  for (const mockup of mockups) {
    const page = read(`.kim/mockups/${mockup}.html`);
    if (page === null) {
      found.push({ file, line, say: `.kim/mockups/${mockup}.html is not there` });
      continue;
    }
    const compared = read(`.kim/compared/${mockup}.json`);
    const last = compared && JSON.parse(compared).checks?.at(-1)?.hash;
    if (last !== createHash("sha256").update(page).digest("hex"))
      found.push({
        file,
        line,
        say: `.kim/mockups/${mockup}.html was not compared with the design rules and corrections as it is now: kim compare .kim/mockups/${mockup}.html`,
      });
  }
  return found;
}

export function find({ files, read }) {
  const has = new Set(files);
  const maybe = (file) => (has.has(file) ? read(file) : null);
  return files.flatMap((file) => {
    if (!PRDS_PUBLIC && /^docs\/prds\/(?!README\.md$)/.test(file))
      return [
        {
          file,
          line: 1,
          say: "is in docs/prds, and the owner has not said PRDs can be public. Keep it in its private document (docs/prds/README.md)",
        },
      ];
    const [, folder, name] = /^docs\/(prds|stages)\/([^/]+\.md)$/.exec(file) ?? [];
    if (folder === "prds" && name !== "README.md") return prd(file, read(file));
    if (folder === "stages" && isSpecFile(name)) return spec(file, read(file), maybe);
    return [];
  });
}
