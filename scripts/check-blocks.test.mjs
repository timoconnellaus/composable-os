// The block lint (stage 24, acceptance criterion 12): a fixture block with a price calculation
// fails, a clean one passes, and so does every block the platform ships.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  IN_APP_OPERATION,
  PURCHASE_OPERATION,
} from "../packages/create-composable-os/src/purchase-rules.ts";
import {
  blockFolders,
  lintBillingNames,
  lintBlocks,
  lintDependsOn,
  lintNativeColour,
  lintNoPurchase,
  lintReach,
  lintSource,
  lintUnlisted,
} from "./check-blocks.mjs";
import { scratchDir } from "./scratch-dir.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const fixture = (name) => join(here, "fixtures", "blocks", name);

test("a block with a price calculation fails", () => {
  const problems = lintBlocks([fixture("order-summary")], root);
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /order-summary\.tsx:3: price-calculation: the block calculates a price/,
  );
});

test("a block that shows what the host worked out passes, words in its copy included", () => {
  assert.deepEqual(lintBlocks([fixture("clean-summary")], root), []);
});

test("a capacity check and a permission check fail too", () => {
  assert.equal(lintSource("<div data-avatar={avatar} aria-total={n} />").length, 0);
  assert.equal(lintSource("if (event.placesLeft > 0) buy();")[0]?.rule, "capacity-check");
  assert.equal(lintSource("const canBuy = available >= quantity;")[0]?.rule, "capacity-check");
  assert.equal(lintSource('if (user.role === "admin") show();')[0]?.rule, "permission-check");
  assert.equal(lintSource("const ok = isAdmin && edit;")[0]?.rule, "permission-check");
  assert.equal(lintSource("const net = subtotal - discount;")[0]?.rule, "price-calculation");
  assert.deepEqual(lintSource('// price * 2 in a comment\nconst label = "price + tax";'), []);
});

test("every block the platform ships holds no rules", () => {
  const folders = blockFolders(root);
  assert.ok(folders.length >= 7, `found ${folders.length} blocks`);
  assert.deepEqual(lintBlocks(folders, root), []);
});

test("a noPurchase block that buys or shows a price fails (stage 42: no buying in the app)", () => {
  const problems = lintBlocks([fixture("native-buy")], root);
  assert.ok(
    problems.some((p) => /block\.json: no-purchase: the block lists x\.courses\.buy/.test(p)),
  );
  assert.ok(problems.some((p) => /buy-screen\.tsx:\d+: no-purchase/.test(p)));
  assert.equal(lintNoPurchase("const { start } = courses.useBuy();")[0]?.rule, "no-purchase");
  assert.equal(lintNoPurchase("<Text>{course.price}</Text>")[0]?.rule, "no-purchase");
  assert.deepEqual(lintNoPurchase('<Text>{"Find it on the website"}</Text>'), []);
});

test("no native block changes what a subscription charges (stage 32a: billing on the web only)", () => {
  const marked = lintBlocks([fixture("native-cool-off")], root);
  assert.ok(
    marked.some((p) => /block\.json: no-purchase: the block lists subscription\.coolOff/.test(p)),
  );
  assert.ok(marked.some((p) => /cool-off-screen\.tsx:\d+: no-purchase/.test(p)));
  // Not marked noPurchase: a native block is held to it all the same.
  const unmarked = lintBlocks([fixture("native-portal")], root);
  assert.ok(
    unmarked.some((p) =>
      /block\.json: native-billing: the block lists subscription\.portal/.test(p),
    ),
  );
  assert.ok(unmarked.some((p) => /portal-screen\.tsx:\d+: native-billing/.test(p)));
  assert.equal(lintNoPurchase("const go = courses.useSubscribe();")[0]?.rule, "no-purchase");
  // Leaving one is not a purchase (stage 161, ADR 2212): the app cancels as the website does.
  assert.deepEqual(lintNoPurchase("const leave = courses.useCancelSubscription();"), []);
  assert.deepEqual(lintBillingNames('api.mutation("subscription.cancel")'), []);
  assert.deepEqual(lintBillingNames('api.mutation("subscription.resume")'), []);
  // Reading one is allowed: the app shows the subscription.
  assert.deepEqual(lintNoPurchase("const { data } = courses.useMySubscriptions();"), []);
});

test("a billing operation named as a string, in a subfolder, and unlisted is caught", () => {
  const problems = lintBlocks([fixture("native-string")], root);
  // The string itself, read before strings are blanked, in lib/ (the lint recurses).
  assert.ok(
    problems.some((p) => /lib\/call\.ts:3: native-billing/.test(p)),
    problems.join("\n"),
  );
  // And the block's code names an operation its block.json does not list.
  assert.ok(
    problems.some((p) => /lib\/call\.ts:3: unlisted-operation: .*subscription\.change/.test(p)),
  );
  assert.equal(lintBillingNames('api.mutation("subscription.portal")')[0]?.rule, "native-billing");
  assert.deepEqual(lintBillingNames('api.query("subscription.list", {})'), []);
  // Pausing buys nothing, so a member may do it in the app (stage 162, ADR 2221).
  assert.deepEqual(lintBillingNames('api.mutation("subscription.pause")'), []);
  assert.deepEqual(lintNoPurchase("const pause = memberships.usePauseSubscription();"), []);
  // Cooling off (stage 44 step 7) ends a subscription: web only. Asking whether it is offered is
  // a read the app may make.
  assert.equal(lintBillingNames('api.mutation("subscription.coolOff")')[0]?.rule, "native-billing");
  assert.deepEqual(lintBillingNames('api.query("subscription.coolingOff", {})'), []);
  assert.equal(lintNoPurchase("const end = memberships.useCoolOff();")[0]?.rule, "no-purchase");
  assert.deepEqual(lintNoPurchase("const asked = memberships.useCoolingOff(ids);"), []);
  assert.equal(
    lintUnlisted('call("x.courses.buy")', ["x.courses.course"])[0]?.rule,
    "unlisted-operation",
  );
  assert.deepEqual(lintUnlisted('call("x.courses.buy")', ["x.courses.buy"]), []);
});

// What is used in person is paid for by card in the app (stage 171, ADR 2310): these four sell it. The
// shared parts say what a class needs costs, borrowed or bought at the gym (ADR 2390). None is marked,
// so all are held here to buying nothing any other way.
const SELLS_IN_PERSON = /bookings-native-(?:calendar|one-to-ones|rooms|timetable)$/;
const SAYS_A_PRICE = /bookings-native-parts$/;

test("a native bookings block that sells nothing is marked noPurchase, and none can buy a drop-in", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const natives = blockFolders(root).filter((dir) => /bookings-native-/.test(dir));
  assert.ok(natives.length >= 1);
  for (const dir of natives) {
    const spec = JSON.parse(readFileSync(join(dir, "block.json"), "utf8"));
    const sells = SELLS_IN_PERSON.test(dir);
    if (!sells && !SAYS_A_PRICE.test(dir)) assert.equal(spec.noPurchase, true, dir);
    else {
      assert.equal(
        spec.operations.some((op) => IN_APP_OPERATION.test(op)),
        sells,
        dir,
      );
      for (const file of readdirSync(dir).filter((name) => /\.tsx?$/.test(name))) {
        const code = readFileSync(join(dir, file), "utf8");
        assert.doesNotMatch(code, /\b(?:useBuy\w*|checkout|orderStart)\b/, join(dir, file));
      }
    }
  }
  // Booking with a use already held is not a purchase; paying for a drop-in (x.bookings.buy, step
  // 8) is, and a noPurchase block may not name it, in its code or its operations.
  assert.deepEqual(lintNoPurchase('call("x.bookings.book")'), []);
  assert.equal(lintNoPurchase("const go = bookings.useBuy();")[0]?.rule, "no-purchase");
  for (const dir of natives) {
    const ops = JSON.parse(readFileSync(join(dir, "block.json"), "utf8")).operations ?? [];
    assert.ok(!ops.some((op) => PURCHASE_OPERATION.test(op)), dir);
  }
  // The web drop-in block is the one that buys.
  const dropIn = blockFolders(root).find((dir) => /bookings-drop-in$/.test(dir));
  assert.ok(dropIn);
  assert.ok(
    JSON.parse(readFileSync(join(dropIn, "block.json"), "utf8")).operations.includes(
      "x.bookings.buy",
    ),
  );
});

test("a noPurchase block may not pay in the app either: what is used online is bought on the web", () => {
  const problems = lintBlocks([fixture("native-pay-online")], root);
  for (const op of ["order.startInApp", "subscription.startInApp"]) {
    assert.ok(
      problems.some((p) => p.includes(`no-purchase: the block lists ${op}`)),
      op,
    );
  }
  assert.ok(problems.some((p) => /pay-online-screen\.tsx:\d+: no-purchase/.test(p)));
  assert.equal(lintNoPurchase("<PayStep pay={pay} />")[0]?.rule, "no-purchase");
  assert.equal(lintNoPurchase("const run = pay.hooks.useJoinInApp();")[0]?.rule, "no-purchase");
});

test("every native courses block is marked noPurchase", async () => {
  const { readFileSync } = await import("node:fs");
  const natives = blockFolders(root).filter((dir) => /courses-native-/.test(dir));
  assert.ok(natives.length >= 4);
  for (const dir of natives) {
    assert.equal(JSON.parse(readFileSync(join(dir, "block.json"), "utf8")).noPurchase, true, dir);
  }
});

test("a native block's text, spinner and colours come from the theme (readable on a dark theme)", () => {
  const problems = lintBlocks([fixture("native-dark")], root).filter(
    (p) => !p.includes("native-text-font"),
  );
  const at = (line, rule) => problems.some((p) => p.includes(`dark-screen.tsx:${line}: ${rule}`));
  assert.ok(at(7, "native-text-colour"), problems.join("\n"));
  assert.ok(at(8, "native-text-colour"), problems.join("\n"));
  assert.ok(at(12, "native-text-colour"), "the ActivityIndicator with no colour");
  assert.ok(at(18, "native-literal-colour"), "the background of its own");
  // The themed Text and the one inside it, which inherits its colour, pass.
  assert.equal(problems.length, 4, problems.join("\n"));

  const rules = (source) =>
    lintNativeColour(source)
      .map((p) => p.rule)
      .filter((rule) => rule !== "native-text-font");
  // native-base's Text takes the theme's colour by itself.
  assert.deepEqual(
    rules('import { Text } from "../native-base/text.tsx";\nconst a = <Text>Hi</Text>;'),
    [],
  );
  // React Native's own, renamed, is still checked; an inline themed colour passes.
  assert.deepEqual(rules('import { Text as T } from "react-native";\nconst a = <T>Hi</T>;'), [
    "native-text-colour",
  ]);
  assert.deepEqual(
    rules(
      'import { Text } from "react-native";\nconst a = <Text style={{ color: theme.color.muted }}>Hi</Text>;',
    ),
    [],
  );
  // A colour that is not the theme's, in a prop or a style, is refused.
  assert.deepEqual(
    rules(
      'import { ActivityIndicator } from "react-native";\nconst a = <ActivityIndicator color="#000" />;',
    ),
    ["native-text-colour", "native-literal-colour"],
  );
  // Words in the danger colour are refused; dangerText, and danger on a border, pass.
  assert.deepEqual(
    rules(
      'import { Text, StyleSheet } from "react-native";\nconst a = <Text style={s.e}>No</Text>;\nconst s = StyleSheet.create({ e: { color: theme.color.danger }, b: { borderColor: theme.color.danger } });',
    ),
    ["native-danger-text"],
  );
  assert.deepEqual(
    rules(
      'import { Text, StyleSheet } from "react-native";\nconst a = <Text style={s.e}>No</Text>;\nconst s = StyleSheet.create({ e: { color: theme.color.dangerText } });',
    ),
    [],
  );
  // Both branches of a conditional style must give a colour.
  assert.deepEqual(
    rules(
      'import { Text, StyleSheet } from "react-native";\nconst a = <Text style={on ? s.a : s.b}>Hi</Text>;\nconst s = StyleSheet.create({ a: { color: theme.color.text }, b: { fontSize: 1 } });',
    ),
    ["native-text-colour"],
  );
});

test("a native block's text names the theme's font (React Native has no default of the app's)", () => {
  const rules = (source) =>
    lintNativeColour(source)
      .map((p) => p.rule)
      .filter((rule) => rule === "native-text-font");
  // native-base's Text has the theme's font already.
  assert.deepEqual(
    rules('import { Text } from "../native-base/text.tsx";\nconst a = <Text>Hi</Text>;'),
    [],
  );
  // React Native's Text and TextInput with a colour and no font are refused; one inside another
  // inherits it.
  assert.deepEqual(
    rules(
      'import { Text, TextInput } from "react-native";\nconst a = <Text style={{ color: theme.color.text }}>Hi <Text>there</Text></Text>;\nconst b = <TextInput style={{ color: theme.color.text }} />;',
    ),
    ["native-text-font", "native-text-font"],
  );
  // A font from a style sheet, on every branch, passes.
  assert.deepEqual(
    rules(
      'import { Text, StyleSheet } from "react-native";\nconst a = <Text style={on ? s.a : [s.b, { color: theme.color.muted }]}>Hi</Text>;\nconst s = StyleSheet.create({ a: { fontFamily: theme.font.family }, b: { fontFamily: theme.font.family } });',
    ),
    [],
  );
});

// dependsOn is what cos add copies with a block (issue #577): it matches the block's imports.
function blocksOf(files) {
  const dir = scratchDir("blocks-");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, "blocks", path)), { recursive: true });
    writeFileSync(join(dir, "blocks", path), text);
  }
  return dir;
}
const manifest = (name, dependsOn, files = []) =>
  JSON.stringify({ name, pack: null, skin: "web", operations: [], files, dependsOn });

test("a block that imports a block it does not list fails, at the import", () => {
  const dir = blocksOf({
    "ui-select/block.json": manifest("ui-select", []),
    "ui-select/select.tsx": "export const Select = () => null;",
    "ui-button/block.json": manifest("ui-button", []),
    "ui-button/button.tsx": "export const Button = () => null;",
    "web-form/block.json": manifest("web-form", ["ui-button"], ["form.tsx", "parts/row.tsx"]),
    "web-form/form.tsx": [
      'import { Button } from "../ui-button/button.tsx";',
      '// import { Old } from "../ui-old/old.tsx";',
      'import { Select } from "../ui-select/select.tsx";',
      'import { rows } from "./rows.ts";',
      'import { sections } from "../blocks/account-sections.gen.ts";',
    ].join("\n"),
    "web-form/parts/row.tsx": 'import { Select } from "../../ui-select/select.tsx";',
  });
  const problems = lintBlocks([join(dir, "blocks", "web-form")], dir);
  assert.equal(problems.length, 2, problems.join("\n"));
  assert.match(
    problems[0],
    /web-form\/form\.tsx:3: depends-on: the block imports ui-select, which its block\.json does not list/,
  );
  // A file in a folder of the block is read too.
  assert.match(problems[1], /web-form\/parts\/row\.tsx:1: depends-on/);
});

test("a block listed and never imported fails, unless it is given as a prop and says so", () => {
  const dir = blocksOf({
    "ui-button/block.json": manifest("ui-button", []),
    "rich-text/block.json": manifest("rich-text", []),
    "web-player/block.json": manifest("web-player", ["ui-button", "rich-text"]),
    "web-player/player.tsx": 'import { Button } from "../ui-button/button.tsx";',
  });
  const player = join(dir, "blocks", "web-player");
  const names = new Set(["ui-button", "rich-text", "web-player"]);
  const spec = JSON.parse(manifest("web-player", ["ui-button", "rich-text"]));
  const unused = lintDependsOn(player, spec, names, {});
  assert.equal(unused.length, 1);
  assert.match(unused[0].message, /lists rich-text in dependsOn and imports nothing from it/);
  const given = { "web-player": { "rich-text": "drawn by a renderer passed in as a prop" } };
  assert.deepEqual(lintDependsOn(player, spec, names, given), []);
  // An allowance nothing needs any more is refused, so the list stays true.
  const stale = { "web-player": { "ui-button": "was a prop once" } };
  assert.match(
    lintDependsOn(player, spec, names, stale)[1].message,
    /is in GIVEN for ui-button, which it imports/,
  );
});

test("a block and its block.json list the same files: one missing from either fails, naming it", () => {
  const dir = blocksOf({
    "web-form/block.json": manifest("web-form", [], ["form.tsx", "gone.tsx", "LICENSE"]),
    "web-form/form.tsx": 'import { Row } from "./parts/row.tsx";',
    "web-form/parts/row.tsx": "export const Row = () => null;",
    "web-form/form.css": ".form {}",
  });
  const problems = lintBlocks([join(dir, "blocks", "web-form")], dir);
  assert.equal(problems.length, 3, problems.join("\n"));
  assert.match(problems[2], /lists gone\.tsx in files, which is not in the block/);
  assert.match(problems[0], /web-form\/block\.json:1: files: the block has form\.css/);
  assert.match(problems[1], /has parts\/row\.tsx, which its block\.json does not list in files/);
});

test("a block that reaches into another pack, or imports the other skin, fails", () => {
  const dir = scratchDir("block-reach-");
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write(
    "packs/a/blocks/a-list/list.tsx",
    'import { Row } from "../../../b/blocks/b-parts/row.tsx";\nimport { useList } from "../../client/index.ts";\nimport { View } from "react-native";\nimport { Star } from "lucide-react-native";',
  );
  const block = join(dir, "packs/a/blocks/a-list");
  const rules = (skin, reaches) =>
    lintReach(block, { skin }, dir, reaches).map((p) => `${p.rule}:${p.line}`);
  assert.deepEqual(rules("web", {}), ["other-pack:1", "other-skin:3"]);
  assert.deepEqual(rules("native", { "a-list": "b" }), []);
  write(
    "packs/a/blocks/a-list/list.tsx",
    'import { Button } from "@composable-os/ui/components/button";',
  );
  assert.deepEqual(rules("native", { "a-list": "b" }), ["other-skin:1", "other-pack:1"]);
  // The block beside it, when it is the other skin's, listed in dependsOn or not.
  write(
    "packs/a/blocks/a-native-row/block.json",
    manifest("a-native-row", []).replace("web", "native"),
  );
  write("packs/a/blocks/a-list/list.tsx", 'import { Row } from "../a-native-row/row.tsx";');
  assert.deepEqual(rules("web", {}), ["other-skin:1"]);
  assert.deepEqual(rules("native", {}), []);
});
