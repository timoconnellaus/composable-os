// Factory item i732 (issue #732): the retro and the coordinator say where a factory fix is filed.
// An engine fix goes to Keep it moving and this factory does not queue it; a fix to this
// project's own rules is a `factory` issue here, as before.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

const retro = read("docs/factory/roles/retro.md");
const coordinator = read("docs/factory/roles/coordinator.md");

const SLUG = "timoconnellaus/keep-it-moving";
const KIM = /timoconnellaus\/keep-it-moving|Keep it moving/i;
const OWN = /\.factory\/config\.mjs|docs\/factory\//;
const NOT_QUEUED =
  /\b(does not|doesn't|do not|don't|never|not|no)\b[^.\n]{0,60}\b(queue|queued|queues|add|added|build|built|item)\b/i;
const flat = (text) => text.replace(/\s*\n\s*/g, " ");

// The part of a brief under a heading, up to the next heading of the same or a higher level.
function section(text, heading) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^#+\s/.test(l) && l.includes(heading));
  assert.ok(start >= 0, `the brief has a section "${heading}"`);
  const level = lines[start].match(/^#+/)[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

// Paragraphs and list items, each one block (a list item's wrapped lines stay with it).
function blocks(text) {
  const out = [];
  let cur = [];
  const flush = () => {
    if (cur.length) out.push(cur.join("\n"));
    cur = [];
  };
  for (const line of text.split("\n")) {
    if (line.trim() === "" || /^#+\s/.test(line)) {
      flush();
      if (line.trim() !== "") out.push(line);
      continue;
    }
    if (/^\s*(\d+\.|[-*])\s/.test(line)) flush();
    cur.push(line);
  }
  flush();
  return out;
}

// The item retro's brief: everything in retro.md but the stage retro's section. Its steps may
// point to a shared section ("Where a fix goes") for the lists and commands, so that counts.
function itemRetro() {
  const stage = section(retro, "At the end of a stage");
  return retro.replace(stage, "");
}

// A command written here states where its fix goes when its block names this project's own rules
// (or this repo, as the "both" case's waiting issue does), or the command itself goes to Keep it moving.
const HERE = /own rules|this repo\b|\.factory\/config\.mjs|docs\/factory\//i;

// Each `gh issue create ...` command in a block, joined across a wrapped inline code span.
function issueCommands(block) {
  return [...flat(block).matchAll(/`(gh issue create[^`]*)`/g)].map((m) => m[1]);
}
const toKim = (cmd) => new RegExp(`(-R|--repo)[ =]${SLUG}`).test(cmd);

test("Given an item retro whose fix is to the engine, when it opens the fix, then it files it in Keep it moving with gh -R and the factory label", () => {
  const item = section(retro, "After an item");
  const cmds = blocks(item).flatMap(issueCommands);
  const kim = cmds.filter(toKim);
  assert.ok(
    kim.length > 0,
    `a gh issue create with -R ${SLUG} in "After an item": ${cmds.join(" | ")}`,
  );
  assert.ok(
    kim.some((c) => /--label[ =]factory\b/.test(c)),
    `the Keep it moving issue carries --label factory: ${kim.join(" | ")}`,
  );
});

test("Given an engine fix filed in Keep it moving, when the item retro says what happens next, then it says this factory does not queue it", () => {
  const item = section(retro, "After an item");
  const said = blocks(item).some((b) => KIM.test(b) && NOT_QUEUED.test(flat(b)));
  assert.ok(
    said,
    'a block of "After an item" naming Keep it moving says the fix is not queued here',
  );
});

test("Given an item retro, when it tells engine fixes apart, then it names what the engine is: the stations, the guard, Keep it moving's factory/", () => {
  const item = itemRetro();
  const engine = flat(
    blocks(item)
      .filter((b) => KIM.test(b))
      .join(" "),
  );
  assert.ok(/\bengine\b/i.test(engine), "the block naming Keep it moving says engine");
  for (const part of [/station/i, /guard/i, /factory\//]) {
    assert.ok(part.test(engine), `the engine's parts include ${part}`);
  }
});

test("Given an item retro whose fix is to this project's own rules, when it opens the fix, then it files a factory and factory-fix issue here, naming .factory/config.mjs or docs/factory/", () => {
  const item = itemRetro();
  const here = blocks(item).filter((b) => {
    const cmds = issueCommands(b).filter((c) => !toKim(c));
    return (
      OWN.test(flat(b)) &&
      cmds.some((c) => /--label[ =]factory\b(?!-)/.test(c) && /--label[ =]factory-fix\b/.test(c))
    );
  });
  assert.ok(
    here.length > 0,
    "a block naming this project's own rules files a factory-fix issue in this repo",
  );
});

test("Given an item retro, when any gh issue create is written, then it says where the fix goes (Keep it moving, or this project's own rules)", () => {
  const item = itemRetro();
  const all = blocks(item).flatMap(issueCommands);
  assert.ok(all.length > 0, "the item retro still opens issues");
  for (const b of blocks(item)) {
    for (const cmd of issueCommands(b)) {
      assert.ok(
        toKim(cmd) || HERE.test(flat(b)),
        `this command has no stated destination, so an engine fix would land here: ${cmd}`,
      );
    }
  }
});

test("Given a fix that needs both the engine and this project, when the retro files it, then it is two issues and this repo's waits on the engine's", () => {
  const said = blocks(retro).some((b) => {
    const f = flat(b);
    return /\btwo issues\b/i.test(f) && /\bwait/i.test(f) && (KIM.test(f) || /\bengine\b/i.test(f));
  });
  assert.ok(
    said,
    "retro.md says a fix needing both is two issues, this repo's waiting on the engine's",
  );
});

test("Given a stage retro, when the owner's picked fixes become issues, then it says engine fixes go to Keep it moving and the rest are factory issues here", () => {
  const stage = section(retro, "At the end of a stage");
  assert.ok(KIM.test(stage), '"At the end of a stage" names Keep it moving for engine fixes');
  assert.ok(
    /`factory`|--label[ =]factory\b/.test(stage),
    "the stage retro still makes factory issues here",
  );
});

test("Given the coordinator turning factory fixes into items, when a fix is to the engine, then it is filed in Keep it moving and not queued here", () => {
  assert.ok(coordinator.includes(SLUG), `coordinator.md names ${SLUG}`);
  const said = blocks(coordinator).some((b) => b.includes(SLUG) && NOT_QUEUED.test(flat(b)));
  assert.ok(
    said,
    `a block of coordinator.md naming ${SLUG} says the fix is not queued or added here`,
  );
});

test("Given the coordinator turning factory fixes into items, when a fix is to this project's own rules, then it is an issue here", () => {
  // `docs/factory/roles/retro.md` is already named here today, as the retro's brief: it doesn't count.
  const OWN_RULES = /\.factory\/config\.mjs|own rules|docs\/factory\/(?!roles\/retro\.md)/i;
  const said = blocks(coordinator).some((b) => {
    const f = flat(b);
    return OWN_RULES.test(f) && /\bissue/i.test(f);
  });
  assert.ok(
    said,
    "coordinator.md says a fix to .factory/config.mjs or docs/factory/ is an issue here",
  );
});
