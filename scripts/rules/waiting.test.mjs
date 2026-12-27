import assert from "node:assert/strict";
import { test } from "node:test";
import { waitingIn } from "./waiting.mjs";

const SCREEN = "apps/app/src/routes/x.tsx";
const count = (source, file = SCREEN) => waitingIn(file, source).length;

test("refuses waiting words wherever a person reads them", () => {
  for (const text of [
    "Loading…",
    "Loading...",
    "Loading",
    "Loading your bookings…",
    "Please wait",
    "Please wait while we get your classes.",
    "One moment…",
    "Fetching members…",
    "Searching…",
    "Getting ready…",
    "Still loading…",
  ]) {
    assert.equal(count(`const a = <p>${text}</p>;`), 1, text);
    assert.equal(count(`const a = { waiting: ${JSON.stringify(text)} };`), 1, text);
    assert.equal(
      count(`const a = <p>{busy ? ${JSON.stringify(text)} : "Load more"}</p>;`),
      1,
      text,
    );
  }
  assert.equal(count("const a = <p aria-busy>Loading {block}…</p>;"), 1);
  assert.equal(count("const a = <p>{`Loading ${name}…`}</p>;"), 1);
});

test("lets through what only a screen reader says, and words that are not a wait", () => {
  for (const source of [
    'const a = <div role="status" aria-label="Loading Enquiries" />;',
    'const a = <div role="status" aria-label={label ? `Loading ${label}` : "Loading"} />;',
    'const a = <View accessibilityLabel="Loading" />;',
    'const a = <span className="sr-only" role="status">{busy ? "Loading more…" : ""}</span>;',
    "// Loading…\nconst a = <LoadMore>Load more</LoadMore>;",
    "const a = <p>The loading dock is at the back.</p>;",
    'const a = "Could not load your bookings.";',
  ])
    assert.equal(count(source), 0, source);
});

test("reads packs' message files, blocks and the apps a client starts from", () => {
  const source = 'export const en = { loading: "Loading the timetable…" };';
  for (const file of [
    "packs/bookings/messages/en.ts",
    "packs/bookings/blocks/native-x/x.tsx",
    "blocks/web-account/account.tsx",
    "packages/client/src/calendar.ts",
    "templates/client/apps/web/src/routes/a.tsx",
  ])
    assert.equal(count(source, file), 1, file);
});

test("refuses what is going on, said while an answer is still to come", () => {
  for (const source of [
    "const a = () => { if (mine.isPending) return <Text>Checking whether this is yours…</Text>; };",
    "const a = leaving.isPending ? <p>Working out the last day…</p> : null;",
    "const a = used.isLoading && <span>Measuring...</span>;",
    "const a = mine.isPending ? <p>Checking {name}…</p> : null;",
    "const a = mine.isPending ? <p>Checking <b>{name}</b> now…</p> : null;",
    "const a = mine.isPending ? <p>{`Checking ${name}…`}</p> : null;",
    "const a = !mine.isPending ? <List /> : <p>Checking this…</p>;",
    'const a = mine.isPending ? <Empty title="Checking this…" /> : null;',
    "const { data, isPending } = useMine(); const a = isPending ? <p>Checking this…</p> : null;",
  ])
    assert.equal(count(source), 1, source);
  for (const source of [
    'const a = <Button>{save.isPending ? "Saving…" : "Save"}</Button>;',
    'const a = <Button label={pay.isPending ? "Opening the payment page…" : "Pay"} />;',
    "save.mutate(); const a = save.isPending ? <p>Checking them in…</p> : null;",
    "const a = opening ? <p>Opening the payment page…</p> : null;",
    "forgetAfter(save, x); const a = save.isPending ? <p>Saving…</p> : null;",
    "const { mutate, isPending } = useSave(); const a = isPending ? <p>Saving…</p> : null;",
    "const { mutateAsync } = save; const a = save.isPending ? <p>Saving…</p> : null;",
    "const a = !mine.isPending && busy ? <p>Opening the page…</p> : null;",
    "const a = mine.isPending ? <List /> : <p>Opening the page…</p>;",
    "const a = mine.isPending ? <div><Button>Saving…</Button></div> : null;",
    'const a = mine.isPending ? <PageSkeleton label="Opening times…" /> : null;',
    'const a = <Text accessibilityRole="progressbar" accessibilityValue={{ now: 3 }}>3 of 10</Text>;',
  ])
    assert.equal(count(source), 0, source);
});

test("refuses words in an element marked busy, whatever they say", () => {
  for (const source of [
    'const a = <p aria-busy="true">Searching…</p>;',
    'const a = <p aria-busy="true">{t("gym.bring.reading")}</p>;',
    "const a = <p aria-busy>{SAYS.reading}</p>;",
    'const a = <div aria-busy="true"><p>{t("gym.bring.reading")}</p></div>;',
    'const a = <p className={busy ? "sr-only" : ""}>Loading…</p>;',
    'const a = <p aria-busy="true">{late ? t("gym.bring.reading") : null}</p>;',
    'const a = <div aria-busy="true">{late && <p>Reading them now</p>}</div>;',
    'const a = <p className={cn(late && "sr-only")}>Loading…</p>;',
    'const a = <Button aria-busy="true">Searching…</Button>;',
    'const a = <div aria-busy="true"><h2>Loading…</h2><Skeleton /></div>;',
    'const a = (\n  <p aria-busy="true">\n    {t("gym.bring.reading")}\n  </p>\n);',
    'const a = <Text accessibilityRole="progressbar">{t("gym.repeat.finding")}</Text>;',
  ])
    assert.equal(count(source), 1, source);
  for (const source of [
    'const a = <div aria-busy="true"><Skeleton /></div>;',
    "const a = <Button aria-busy={busy}>Save</Button>;",
    'const a = <div aria-busy="true"><span className="sr-only">Searching…</span></div>;',
    'const a = <section aria-busy="true"><h2>Bookings</h2><Button>Add</Button><Skeleton /></section>;',
    'const a = <div aria-busy="true"><CardTitle>{t("gym.bookings")}</CardTitle><Skeleton /></div>;',
    'const a = <div aria-busy="true"><span aria-hidden="true">12</span></div>;',
    'const a = <div aria-busy="true"><span className={"sr-only"}>Searching…</span></div>;',
    'const a = <div aria-busy="true"><span className={cn("sr-only", x)}>Searching…</span></div>;',
    'const a = <div aria-busy="true">{late ? <Skeleton /> : null}</div>;',
    'const a = <ul aria-busy="true">{rows.map(row)}</ul>;',
    'const a = <span aria-busy="true" className="sr-only">Searching…</span>;',
    'const a = <View accessibilityRole="progressbar"><Bar /></View>;',
  ])
    assert.equal(count(source), 0, source);
});
