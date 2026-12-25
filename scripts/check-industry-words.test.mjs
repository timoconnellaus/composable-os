import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkCounts, industryWords, wordsReadAtLoad } from "./check-industry-words.mjs";
import { ALLOWED } from "./industry-words.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const said = (source, allowed, file = "packs/x/index.ts") =>
  industryWords(file, source, allowed).map((f) => `${f.line}:${f.word}`);

test("a trade's word in a label, a template or a screen's text is found with its line", () => {
  assert.deepEqual(said('const a = {\n  label: "Coach",\n  help: "Ask the gym first",\n};'), [
    "2:Coach",
    "3:gym",
  ]);
  assert.deepEqual(said("const a = `${n} members wait`;"), ["1:members"]);
  assert.deepEqual(said("const a = <p>Your coach</p>;", [], "blocks/x/x.tsx"), ["1:coach"]);
});

test("a word with a colon, two joined and a field's name with a space are words too", () => {
  assert.deepEqual(said('const a = ["Members:", "Coach/Trainer"];'), [
    "1:Members",
    "1:Coach",
    "1:Trainer",
  ]);
  assert.deepEqual(said('const a = <Row name="Coach name" />;', [], "a.tsx"), ["1:Coach"]);
  assert.deepEqual(said('const a = <input name="coach" />;', [], "a.tsx"), []);
});

test("the trades' words are found as the gym's are", () => {
  assert.deepEqual(said('const a = "A plumber or an electrician";'), [
    "1:plumber",
    "1:electrician",
  ]);
  assert.deepEqual(said('const a = "At TAFE on Mondays, says the tradie";'), [
    "1:TAFE",
    "1:tradie",
  ]);
});

test("a term is not a trade's word", () => {
  assert.deepEqual(said('const a = "{Term:staffmembers} of the {term:business}";'), []);
});

test("keys, ids, comments, SQL and value names are not words", () => {
  assert.deepEqual(
    said(
      [
        "// The coach is told.",
        'import { Coach } from "./the gym.ts";',
        'const a = { "gym.app.member": 1, role: "bookings.coach", kind: "coach" };',
        'const b = "SELECT coach FROM rec_member";',
        'const c = "Hello {member}, see x.bookings.coach and `coach`";',
        'type D = "coach here";',
      ].join("\n"),
    ),
    [],
  );
});

test("someone on the staff, a team or a crew is a member of any business", () => {
  assert.deepEqual(said('const a = "A staff member, a crew member and members of the team";'), []);
});

test("a word a module is about is let through there, and no other", () => {
  assert.deepEqual(said('const a = "Members of the gym";', ["member"]), ["1:gym"]);
});

test("more than the list has left fails and says what to write; fewer asks for the list", () => {
  const one = [{ line: 3, word: "coach", text: "Your coach" }];
  assert.deepEqual(checkCounts({ "a.ts": one }, { "a.ts": 1 }), []);
  assert.match(checkCounts({ "a.ts": one }, {})[0], /a\.ts:3 "coach" in: Your coach/);
  assert.match(checkCounts({ "a.ts": one }, {})[0], /\{term:staffmember\}/);
  assert.match(checkCounts({}, { "a.ts": 1 })[0], /has 0 left .* says 1/);
});

test("every allowance is for something that exists, and says why", () => {
  for (const [path, { words, why }] of Object.entries(ALLOWED)) {
    assert.ok(existsSync(join(ROOT, path)), path);
    assert.ok(words.length && why.length > 10, path);
  }
  const left = JSON.parse(readFileSync(join(ROOT, "scripts/industry-words-left.json"), "utf8"));
  for (const path of Object.keys(left)) assert.ok(existsSync(join(ROOT, path)), path);
});

test("a word read as the file loads is refused, and one read as it is drawn is not", () => {
  const at = (source) =>
    wordsReadAtLoad(
      "packs/x/blocks/a.tsx",
      `import { t } from "@composable-os/pack-x/messages";\n${source}`,
    );
  assert.deepEqual(at('const A = { label: t("a.b") };'), [2]);
  assert.deepEqual(at('const A = ["a"].map((k) => t(k));'), [2]);
  assert.deepEqual(at('const a = () => ({ label: t("a.b") });'), []);
  assert.deepEqual(at('const A = { get label() { return t("a.b"); } };'), []);
  assert.deepEqual(wordsReadAtLoad("a.ts", 'const t = (x: string) => x;\nconst A = t("a.b");'), []);
});
