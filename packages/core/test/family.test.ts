// Stage 163 (ADRs 2230 to 2234): a parent adds a child, signs for them, joins them to a plan and
// pays; a child who joins alone has a parent sign by an emailed link; too old for a plan; turning
// 18; a merge and an erase. The clock is each test's own, the provider and the email are doubles.
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  memoryEventSink,
  runFamilySweep,
  runPlanPriceSweep,
  sendFamilyMail,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { connectMail, mailDouble } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";
import { plusDays, schedules } from "./plan-schedule.ts";

const GYM = extId("family");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const MEMBERSHIP = `${GYM}.membership`;
const POINT = `pk${Date.now().toString(36)}`;
const RETURN = "https://gym.example.com/account";

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const mail = mailDouble(payments.runtime);
const TODAY = new Date().toISOString();
const env = { now: TODAY, payments, events: () => events };
const Schedule = schedules(env);
const clock = () => new Date(env.now);
let admin: ActingUser;
let member: ActingUser;
let parent: Buyer;

const runtime = { ...mail.runtime, appOrigin: async () => "https://gym.example.com" };
const with_ = () => ({ integrations: runtime, events, clock });
const staff = (user = admin) => context(user, with_());
const as = (buyer: Buyer) => outside(buyer.principal, with_());
const visitor = () => outside({ kind: "public" }, with_());
const sentTo = (address: string) => mail.delivered.filter((m) => m.to.includes(address));
const settings = (values: Record<string, unknown>) => run("ages.updateSettings", values, staff());

/** The birth date of someone who turns `age` this many days from now, on the test's clock. */
const turning = (age: number, inDays: number) => {
  const day = plusDays(env.now, inDays).slice(0, 10);
  return `${Number(day.slice(0, 4)) - age}${day.slice(4)}`;
};

interface Child {
  plans: { yours: boolean; price: { amount: number } | null }[];
  personId: string;
  firstName: string;
  age: number | null;
  signing: { state: string; by: string | null };
  signIn: { may: boolean; has: boolean; email: string | null };
  waiting: string[];
  turns18On: string | null;
  kept: boolean;
}
interface View {
  mayAdd: boolean;
  children: Child[];
  checking: { id: string; firstName: string }[];
  tooOld: {
    id: string;
    personId: string;
    what: string;
    birthday: string;
    happensOn: string;
    toPlanTitle: string | null;
    price: { amount: number } | null;
    yours: boolean;
  }[];
  self: {
    signing: { state: string; by: string | null };
    turns18On: string | null;
    parents: { personId: string; access: string; kept: boolean }[];
    mayChoose: boolean;
  };
}
const view = (buyer: Buyer) => run<View>("me.family.view", {}, as(buyer));
const add = (values: Record<string, unknown> = {}, by = parent) =>
  run<{ state: string; personId: string | null; says: string }>(
    "me.family.add",
    { givenName: "Leo", familyName: unique("Fixture"), birthDate: turning(9, 200), ...values },
    as(by),
  );
const child = async (values: Record<string, unknown> = {}, by = parent) =>
  (await add(values, by)).personId as string;

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;
}
const newPlan = (title: string, values: Record<string, unknown> = {}) =>
  create(PLAN, { title, status: "on_sale", uses: 3, ...values });
const newPrice = (plan: string, amount: number, values: Record<string, unknown> = {}) =>
  create(PRICE, {
    title: `${amount}`,
    plan,
    amount,
    unit: "week",
    count: 4,
    lengthUnit: "none",
    shown: "shown",
    ...values,
  });
const ages = (from: number | null, to: number | null) => ({
  ...(from === null ? {} : { agesFrom: from }),
  ...(to === null ? {} : { agesTo: to }),
});

const start = (plan: string, holderPersonId: string | undefined, by = parent) =>
  run<{ subscriptionId: string }>(
    "subscription.start",
    {
      plan: { object: PLAN, id: plan },
      returnUrl: RETURN,
      ...(holderPersonId ? { holderPersonId } : {}),
    },
    as(by),
  );
const join = async (plan: string, holder: string | undefined, by = parent) =>
  new Schedule((await start(plan, holder, by)).subscriptionId).paid();
const sub = (id: string) =>
  rawSql.first<Record<string, unknown>>("SELECT * FROM core_subscription WHERE id = ?", id);
const step = (id: string) =>
  rawSql.first<Record<string, unknown>>(
    "SELECT * FROM core_age_step WHERE subscription_id = ?",
    id,
  );
const sweep = () => runFamilySweep(db, with_());
const memberships = (personId: string) =>
  run<{ items: { values: Record<string, unknown> }[] }>(
    "record.list",
    { object: MEMBERSHIP, filter: { field: "person", op: "eq", value: personId } },
    staff(),
  ).then((page) => page.items);
const told = async (prefix: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT count(*) AS n FROM core_notifications WHERE dedupe_key LIKE ?",
        `${prefix}%`,
      )
    )?.n ?? 0,
  );

/** A child with a sign-in of their own, linked to nobody. */
async function teen(age: number): Promise<Buyer> {
  const buyer = await createBuyer(admin, unique("teen"));
  await run(
    "person.birthDate.set",
    { personId: buyer.principal.personId, birthDate: turning(age + 1, 100) },
    staff(),
  );
  return buyer;
}
const link = (guardian: Buyer, dependantId: string) =>
  run<{ id: string }>(
    "person.link.add",
    { guardianId: guardian.principal.personId, dependantId },
    staff(),
  );

beforeAll(async () => {
  events = memoryEventSink();
  admin = await createUser("admin");
  member = await createUser("member");
  const m = planPricesFixture(GYM, { point: POINT });
  expect(validateManifest(m).issues).toEqual([]);
  await reconcile(m);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    GYM,
    jsonColumn(m),
    admin.id,
    TODAY,
    TODAY,
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
  await connectMail(admin);
}, 60_000);

beforeEach(async () => {
  events = memoryEventSink();
  env.now = TODAY;
  parent = await createBuyer(admin, unique("parent"));
  await settings({
    parentsAdd: true,
    parentSigns: false,
    tooOld: "ask",
    tellWeeks: 4,
    signInFrom: 13,
  });
});

describe("a parent adds a child", () => {
  it("makes a new person with the birthday, linked to them, and tells staff", async () => {
    const added = await add({ note: "Bee stings. Fixture note." });
    expect(added).toMatchObject({ state: "added", says: "Leo is on your account." });
    const mine = await view(parent);
    expect(mine.children).toMatchObject([
      { personId: added.personId, firstName: "Leo", age: 8, signing: { state: "none" } },
    ]);
    expect(await told("family.request:")).toBeGreaterThan(0);
    // The note is for the staff who look after families, on the child, and for nobody else.
    const get = (user: ActingUser) =>
      run<{ requests: { note: string }[] }>(
        "family.get",
        { personId: added.personId },
        staff(user),
      );
    expect((await get(admin)).requests).toMatchObject([{ note: "Bee stings. Fixture note." }]);
    expect((await get(member)).requests).toEqual([]);
    const audit = await rawSql.all<{ row: string }>(
      "SELECT CAST(core_audit AS text) AS row FROM core_audit WHERE operation = 'me.family.add'",
    );
    expect(audit.length).toBeGreaterThan(0);
    for (const { row } of audit)
      expect(row).not.toMatch(/Bee stings|\d{4}-\d{2}-\d{2}"\s*,?\s*"note/);
  });

  it("asks staff when someone with that name and birthday is on file, and links nobody", async () => {
    const birthDate = turning(9, 200);
    const familyName = unique("Samename");
    const known = await run<{ id: string }>(
      "person.create",
      { givenName: "Leo", familyName },
      staff(),
    );
    await run("person.birthDate.set", { personId: known.id, birthDate }, staff());
    const added = await add({ givenName: "leo", familyName: familyName.toUpperCase(), birthDate });
    expect(added.state).toBe("checking");
    expect(added.personId).toBeNull();
    expect(added.says).toMatch(/ will check and link leo\.$/);
    let mine = await view(parent);
    expect(mine.children).toEqual([]);
    expect(mine.checking).toMatchObject([{ firstName: "leo" }]);
    // Asked again: the same answer, one request.
    await add({ givenName: "Leo", familyName, birthDate });
    const { requests } = await run<{
      requests: { id: string; matches: { id: string }[]; age: number }[];
    }>("family.get", { personId: parent.principal.personId }, staff());
    expect(requests).toMatchObject([{ matches: [{ id: known.id }], age: 8 }]);
    const id = requests[0]?.id;
    // Nobody but one of those people is linked by it.
    const other = await child();
    expect(
      await refusal(run("family.requestAnswer", { id, do: "link", personId: other }, staff())),
    ).toMatchObject({ code: "invalid_input" });
    expect(
      (await refusal(run("family.requestAnswer", { id, do: "add" }, staff(member)))).code,
    ).toBe("forbidden");
    await run("family.requestAnswer", { id, do: "link", personId: known.id }, staff());
    mine = await view(parent);
    expect(mine.children.map((c) => c.personId)).toContain(known.id);
    expect(mine.checking).toEqual([]);
    expect(sentTo(parent.email).at(-1)?.subject).toMatch(/is on your account/);
  });

  it("is refused where parents may not, for an adult, by a child, and past the day's limit", async () => {
    await settings({ parentsAdd: false });
    expect(await refusal(add())).toMatchObject({ details: { rule: "family_adding_off" } });
    expect((await view(parent)).mayAdd).toBe(false);
    await settings({ parentsAdd: true });
    expect(await refusal(add({ birthDate: turning(19, 100) }))).toMatchObject({
      details: { rule: "family_adult" },
    });
    expect(await refusal(add({}, await teen(15)))).toMatchObject({
      details: { rule: "family_minor" },
    });
    for (let n = 0; n < 5; n += 1) await add({ givenName: `Kid${n}` });
    expect((await refusal(add())).code).toBe("rate_limited");
  });

  it("takes a child off at once, and asks staff when they hold a plan", async () => {
    const free = await child();
    expect(await run("me.family.remove", { personId: free }, as(parent))).toEqual({
      state: "removed",
    });
    const leo = await child({ givenName: "Leo2" });
    const plan = await newPlan("Junior");
    await newPrice(plan, 40);
    await join(plan, leo);
    expect(await run("me.family.remove", { personId: leo }, as(parent))).toEqual({
      state: "asked",
    });
    expect((await view(parent)).children).toMatchObject([{ personId: leo, waiting: ["remove"] }]);
    const { requests } = await run<{ requests: { id: string }[] }>(
      "family.get",
      { personId: leo },
      staff(),
    );
    await run("family.requestAnswer", { id: requests[0]?.id, do: "accept" }, staff());
    expect((await view(parent)).children).toEqual([]);
  });

  it("gives a child a sign-in from the age the gym sets, and asks staff about a taken address", async () => {
    const young = await child({ givenName: "Ava", birthDate: turning(7, 90) });
    const old = await child({ givenName: "Sam", birthDate: turning(16, 90) });
    const signIn = (personId: string, email: string) =>
      run<{ state: string }>("me.family.signIn", { personId, email }, as(parent));
    expect(await refusal(signIn(young, "ava@fixture.example"))).toMatchObject({
      details: { rule: "family_sign_in_age", from: 13 },
    });
    expect((await refusal(signIn(old, parent.email))).details).toMatchObject({
      rule: "family_own_address",
    });
    const stranger = await createBuyer(admin, unique("stranger"));
    expect(await signIn(old, stranger.email)).toEqual({ state: "asked" });
    const teenager = await child({ givenName: "Kit", birthDate: turning(15, 90) });
    const address = `${unique("kit").toLowerCase()}@fixture.example`;
    expect(await signIn(teenager, address)).toEqual({ state: "added" });
    const { customerCodeReason } = await import("../src/customers/accounts.ts");
    expect(await customerCodeReason(db.query, address, env.now)).toBe("invite");
    await settings({ signInFrom: 16 });
    expect(await customerCodeReason(db.query, address, env.now)).toBeNull();
  });

  it("tells staff once when an address on a child's record asks to sign in, and lets the parent in once it is theirs", async () => {
    await run("customer.settings.update", { signup: "open" }, staff());
    const address = `${unique("shared").toLowerCase()}@fixture.example`;
    const leo = await run<{ id: string }>(
      "person.create",
      { givenName: "Leo", emails: [{ email: address }] },
      staff(),
    );
    await run("person.birthDate.set", { personId: leo.id, birthDate: turning(9, 90) }, staff());
    const { customerCodeReason } = await import("../src/customers/accounts.ts");
    const { reportTooYoungToSignIn } = await import("../src/family/too-young.ts");
    const reason = () => customerCodeReason(db.query, address, env.now);
    const notices = () =>
      rawSql.all<{ title: string; body: string; dedupe_key: string }>(
        "SELECT title, body, dedupe_key FROM core_notifications WHERE dedupe_key LIKE 'family.too_young_sign_in:%' AND user_id = ? AND CAST(link AS text) LIKE ?",
        admin.id,
        `%${leo.id}%`,
      );
    expect(await reason()).toBeNull();
    await reportTooYoungToSignIn(db, address, clock());
    await reportTooYoungToSignIn(db, address, clock());
    const [notice, ...more] = await notices();
    expect(more).toEqual([]);
    expect(notice?.body).toMatch(/Leo is too young .* move it to the parent's record/);
    expect(JSON.stringify(notice)).not.toContain(address);

    // Staff move it to the parent's record, as the notice says: the parent gets a code.
    await run("person.update", { id: leo.id, emails: [] }, context(admin));
    await run("person.create", { givenName: "Fixture", emails: [{ email: address }] }, staff());
    expect(await reason()).toBe("open");
    await reportTooYoungToSignIn(db, address, clock());
    expect(await notices()).toHaveLength(1);
  });
});

describe("buying for a child", () => {
  it("charges the parent, gives the child the plan, and names nobody else's child", async () => {
    const leo = await child();
    const plan = await newPlan("Junior", ages(5, 12));
    await newPrice(plan, 40);
    const { id } = await join(plan, leo);
    expect(await sub(id)).toMatchObject({
      payer_person_id: parent.principal.personId,
      holder_person_id: leo,
    });
    expect(await memberships(leo)).toMatchObject([{ values: { status: "active" } }]);
    expect((await view(parent)).children).toMatchObject([
      {
        personId: leo,
        plans: [{ state: "on", yours: true, price: { amount: 4000 }, subscriptionId: id }],
        next: null,
      },
    ]);
    expect(await memberships(parent.principal.personId)).toEqual([]);
    const [order] = await rawSql.all<Record<string, unknown>>(
      "SELECT person_id, for_person_id, total, paid FROM core_order WHERE subscription_id = ?",
      id,
    );
    expect(order).toMatchObject({
      person_id: parent.principal.personId,
      for_person_id: leo,
    });
    expect(Number(order?.paid)).toBe(4000);
    // Another parent cannot join this child, nor themselves act once the link has ended.
    const other = await createBuyer(admin, unique("other"));
    expect((await refusal(start(plan, leo, other))).code).toBe("not_found");
    expect((await refusal(run("me.family.remove", { personId: leo }, as(other)))).code).toBe(
      "not_found",
    );
    const [live] = (
      await run<{ items: { id: string }[] }>("person.link.list", { personId: leo }, staff())
    ).items;
    await run("person.link.end", { id: live?.id }, staff());
    expect((await refusal(start(plan, leo))).code).toBe("not_found");
    expect((await view(parent)).children).toEqual([]);
  });

  it("asks the child's age, not the parent's", async () => {
    const leo = await child();
    const plan = await newPlan("Teens", ages(13, 17));
    await newPrice(plan, 40);
    expect(await refusal(start(plan, leo))).toMatchObject({
      details: { rule: "ages", personId: leo },
    });
  });

  it("lets a second parent see the child, and only who pays see the price", async () => {
    const sam = await child({ givenName: "Sam", birthDate: turning(13, 20) });
    const second = await createBuyer(admin, unique("second"));
    await link(second, sam);
    const plan = await newPlan("Junior", { ...ages(5, 12), tooOld: "move" });
    await newPrice(plan, 40);
    const teens = await newPlan("Teens", ages(13, 17));
    const price = await newPrice(teens, 55);
    await run(
      "record.update",
      { object: PLAN, id: plan, values: { tooOldPlan: teens, tooOldPrice: price } },
      context(admin),
    );
    await join(plan, sam);
    await sweep();
    expect((await view(second)).tooOld).toMatchObject([
      { personId: sam, toPlanTitle: "Teens", price: null, yours: false },
    ]);
    expect((await view(parent)).tooOld).toMatchObject([{ price: { amount: 5500 }, yours: true }]);
    expect((await view(second)).children[0]?.plans).toMatchObject([{ yours: false, price: null }]);
    const id = (await view(second)).tooOld[0]?.id;
    expect(
      (await refusal(run("me.family.tooOldAnswer", { id, what: "end" }, as(second)))).code,
    ).toBe("not_found");
  });
});

describe("a parent or guardian signs", () => {
  beforeEach(() => settings({ parentSigns: true }));

  it("stops a child's plan until their parent signs in the app", async () => {
    const leo = await child();
    const plan = await newPlan("Junior");
    await newPrice(plan, 40);
    expect(await refusal(start(plan, leo))).toMatchObject({
      details: { rule: "guardian_signs", state: "needed", personId: leo },
    });
    const { statement } = await run<{ statement: string }>(
      "me.family.statement",
      { personId: leo },
      as(parent),
    );
    expect(statement).toMatch(/^I am Leo's parent or guardian, and I agree to them joining /);
    await run(
      "me.family.sign",
      { personId: leo, typedName: "Fixture Parent", relationship: "Mother" },
      as(parent),
    );
    await join(plan, leo);
    expect(
      await rawSql.first(
        "SELECT statement, relationship, by FROM core_guardian_signing WHERE person_id = ?",
        leo,
      ),
    ).toEqual({ statement, relationship: "Mother", by: "guardian" });
  });

  it("emails a parent a link that signs once, with the documents due for the child", async () => {
    const sam = await teen(15);
    const plan = await newPlan("Teens");
    await newPrice(plan, 40);
    expect(await refusal(start(plan, undefined, sam))).toMatchObject({
      details: { rule: "guardian_signs", self: true, state: "needed" },
    });
    const to = `${unique("mum").toLowerCase()}@fixture.example`;
    expect(
      await refusal(run("me.family.askToSign", { name: "Me", email: sam.email }, as(sam))),
    ).toMatchObject({ details: { rule: "signing_own_address" } });
    await run("me.family.askToSign", { name: "Fixture Mum", email: to }, as(sam));
    expect((await view(sam)).self.signing).toEqual({ state: "waiting", by: "Fixture Mum" });
    expect((await refusal(start(plan, undefined, sam))).message).toBe(
      "Waiting for Fixture Mum to sign.",
    );
    const [email] = sentTo(to);
    const [, id, token] = /\/sign\/([^?]+)\?token=([0-9a-f]{64})/.exec(email?.text ?? "") ?? [];
    expect(token).toBeTruthy();
    expect(
      await rawSql.first("SELECT token FROM core_family_mail WHERE to_address = ?", to),
    ).toEqual({ token: null });

    const waiver = await publishAgreement(
      (name, input) => run(name, input, context(admin)),
      "waiver",
      { points: [POINT] },
    );
    const open = { id, token };
    const page = await run<{ childName: string; documents: { id: string }[]; state: string }>(
      "signing.view",
      open,
      visitor(),
    );
    expect(page.state).toBe("waiting");
    const versions = page.documents.map((d) => d.id);
    expect(versions).toContain(waiver.versionId);
    expect(
      (await refusal(run("signing.view", { id, token: "0".repeat(64) }, visitor()))).code,
    ).toBe("not_found");
    const sign = { ...open, typedName: "Fixture Mum", relationship: "Mother" };
    expect(await refusal(run("signing.sign", sign, visitor()))).toMatchObject({
      details: { rule: "agreements_due" },
    });
    await run(
      "signing.sign",
      { ...sign, agreements: versions.map((versionId) => ({ versionId })) },
      visitor(),
    );
    expect(
      await rawSql.first(
        "SELECT by, channel, agent_person_id, signing_id FROM core_agreement_acceptance WHERE person_id = ?",
        sam.principal.personId,
      ),
    ).toEqual({ by: "guardian", channel: "link", agent_person_id: null, signing_id: id });
    expect(sentTo(sam.email).at(-1)?.subject).toBe("You can join now");
    expect((await refusal(run("signing.sign", sign, visitor()))).code).toBe("conflict");
    await run("agreement.detach", { documentId: waiver.id, points: [POINT] }, context(admin));
    // It lets them join, and puts nobody on anyone's account.
    await join(plan, undefined, sam);
    expect((await view(sam)).self.parents).toEqual([]);
  });

  it("puts no web address a child typed into an email to someone else", async () => {
    const sam = await teen(15);
    const email = `${unique("mum").toLowerCase()}@fixture.example`;
    const ask = (name: string, by = sam) => run("me.family.askToSign", { name, email }, as(by));
    for (const name of [
      "Win at evil.example",
      "https://evil",
      "www evil",
      "evil\u3002example",
      "ev\u200bil.example",
    ]) {
      expect(await refusal(ask(name)), name).toMatchObject({
        details: { rule: "name_web_address", field: "name" },
      });
    }
    await run(
      "person.update",
      { id: sam.principal.personId, givenName: "evil.example" },
      context(admin),
    );
    expect(await refusal(ask("Fixture Mum"))).toMatchObject({
      details: { rule: "name_web_address" },
    });
    expect(sentTo(email)).toEqual([]);
    await run("person.update", { id: sam.principal.personId, givenName: "Sam" }, context(admin));
    await ask("Dr J.R. O'Neill-St. John");
    expect(sentTo(email)[0]?.text).toMatch(/^Hi Dr J\.R\. O'Neill-St\. John,/);
  });

  it("says the child was emailed only when they have an address", async () => {
    const leo = await child({ birthDate: turning(15, 90) });
    const to = `${unique("gran").toLowerCase()}@fixture.example`;
    const signs = async (personId: string) => {
      await run("family.askToSign", { personId, name: "Fixture Gran", email: to }, staff());
      const [, id, token] =
        /\/sign\/([^?]+)\?token=([0-9a-f]{64})/.exec(sentTo(to).at(-1)?.text ?? "") ?? [];
      const open = { id, token };
      const page = () => run<{ childEmailed: boolean }>("signing.view", open, visitor());
      expect((await page()).childEmailed).toBe(false);
      await run(
        "signing.sign",
        { ...open, typedName: "Fixture Gran", relationship: "Guardian" },
        visitor(),
      );
      return (await page()).childEmailed;
    };
    expect(await signs(leo)).toBe(false);
    expect(await signs((await teen(15)).principal.personId)).toBe(true);
  });

  it("ends an old link, sends three a day, and takes one signed on paper", async () => {
    const sam = await teen(16);
    const to = `${unique("dad").toLowerCase()}@fixture.example`;
    const ask = () => run("me.family.askToSign", { name: "Dad", email: to }, as(sam));
    await ask();
    await ask();
    const links = sentTo(to).map(
      (m) => /\/sign\/([^?]+)\?token=([0-9a-f]{64})/.exec(m.text) as RegExpExecArray,
    );
    const at = (n: number) => ({ id: links[n]?.[1], token: links[n]?.[2] });
    expect((await refusal(run("signing.view", at(0), visitor()))).code).toBe("not_found");
    await run("signing.view", at(1), visitor());
    env.now = plusDays(env.now, 15);
    expect((await refusal(run("signing.view", at(1), visitor()))).code).toBe("not_found");
    expect((await view(sam)).self.signing.state).toBe("needed");
    await ask();
    await ask();
    await ask();
    expect((await refusal(ask())).code).toBe("rate_limited");
    const paper = {
      personId: sam.principal.personId,
      signerName: "Fixture Dad",
      relationship: "Father",
      signedOn: plusDays(env.now, -1).slice(0, 10),
    };
    expect((await refusal(run("family.recordSignature", paper, staff(member)))).code).toBe(
      "forbidden",
    );
    await run("family.recordSignature", paper, staff());
    expect((await view(sam)).self.signing).toEqual({ state: "signed", by: "Fixture Dad" });
  });

  it("asks nobody over the signing age, nor anyone while the setting is off", async () => {
    const plan = await newPlan("Open");
    await newPrice(plan, 40);
    await join(plan, undefined);
    await settings({ parentSigns: false });
    await join(plan, undefined, await teen(15));
  });
});

describe("too old for a plan", () => {
  async function junior(tooOld: string | undefined, birthDate = turning(13, 40)) {
    const teens = await newPlan("Teens", ages(13, 17));
    const price = await newPrice(teens, 55);
    const plan = await newPlan("Junior", {
      ...ages(5, 12),
      ...(tooOld ? { tooOld } : {}),
      ...(tooOld === "move" ? { tooOldPlan: teens, tooOldPrice: price } : {}),
    });
    await newPrice(plan, 40);
    const leo = await child({ birthDate });
    const schedule = await join(plan, leo);
    return { plan, teens, price, leo, schedule, birthday: plusDays(env.now, 40).slice(0, 10) };
  }

  /** Every day's cron from now, with the provider renewing as its periods end. */
  async function days(schedule: Awaited<ReturnType<typeof junior>>["schedule"], count: number) {
    const end = plusDays(env.now, count);
    while (env.now < end) {
      const next = plusDays(env.now, 1);
      const renews = schedule.sub.currentPeriodEnd as string;
      if (renews <= next && !schedule.sub.cancelAtPeriodEnd) await schedule.renew();
      env.now = next;
      await sweep();
      await runPlanPriceSweep(db, with_());
      await schedule.asked();
    }
  }

  it("moves them on the day, at the price they were told, and charges the parent", async () => {
    const { teens, price, leo, schedule, birthday } = await junior("move");
    await days(schedule, 11);
    expect(await step(schedule.id)).toBeNull();
    await days(schedule, 3);
    expect(await step(schedule.id)).toMatchObject({
      what: "move",
      to_plan_id: teens,
      state: "told",
    });
    const [email] = sentTo(parent.email);
    expect(email?.subject).toMatch(/^Leo turns 13 on /);
    expect(email?.text).toMatch(/They move to Teens, .*55.* every 4 weeks/);
    const [card] = (await view(parent)).tooOld;
    expect(card).toMatchObject({ birthday, price: { amount: 5500 } });
    // The price goes up after they were told: they move at the one they were told.
    await run(
      "record.update",
      { object: PRICE, id: price, values: { amount: 99 } },
      context(admin),
    );
    await days(schedule, 60);
    expect(await sub(schedule.id)).toMatchObject({
      plan_id: teens,
      payer_person_id: parent.principal.personId,
      holder_person_id: leo,
      then_plan_id: null,
      moves_at: null,
    });
    expect(Number((await sub(schedule.id))?.amount)).toBe(5500);
    expect(await step(schedule.id)).toMatchObject({ state: "done" });
    const paid = schedule.invoices.map((i) => i.amountPaid);
    expect(paid[0]).toBe(4000);
    expect(paid.at(-1)).toBe(5500);
    // Told once.
    expect(sentTo(parent.email).filter((m) => /turns 13/.test(m.subject))).toHaveLength(1);
    expect(await memberships(leo)).toMatchObject([{ values: { plan: teens } }]);
  });

  it("ends with the period that covers the birthday, so nothing paid for is lost", async () => {
    const { schedule } = await junior("end");
    await days(schedule, 20);
    const told_ = await step(schedule.id);
    expect(told_).toMatchObject({ what: "end", state: "told" });
    // Joined today, paid every 28 days, 13 in 40 days: the second period covers it.
    expect(new Date(told_?.happens_at as string).toISOString()).toBe(plusDays(TODAY, 56));
    const cancels = () =>
      payments.gw.changes.filter(
        (c) => c.method === "cancelSubscription" && c.request.subscriptionId === schedule.id,
      );
    // Still in the first period: ending with it would be before the birthday.
    expect(cancels()).toEqual([]);
    await days(schedule, 10);
    expect(cancels()[0]?.request).toMatchObject({ when: "period_end" });
  });

  describe("once it is set to end", () => {
    const asks = (method: string, id: string) =>
      payments.gw.changes.filter((c) => c.method === method && c.request.subscriptionId === id);
    const resumeNotices = (id: string) => told(`family.too_old_resume:${id}:`);

    /** Leo's plan in its last period: the sweep asked for the end, and the provider says so. */
    async function ending() {
      const it = await junior("end");
      await days(it.schedule, 30);
      expect(asks("cancelSubscription", it.schedule.id).length).toBeGreaterThan(0);
      await it.schedule.ending(true);
      const id = (await step(it.schedule.id))?.id as string;
      const move = () =>
        run(
          "me.family.tooOldAnswer",
          { id, what: "move", planId: it.teens, priceId: it.price },
          as(parent),
        );
      return { ...it, id, move };
    }

    it("keeps the family's choice until the provider says the plan carries on", async () => {
      const { schedule, id, move, teens } = await ending();
      await move();
      expect(asks("resumeSubscription", schedule.id)).toHaveLength(1);
      // The sweep comes first: the plan still reads as ending.
      await sweep();
      expect(await step(schedule.id)).toMatchObject({ state: "told", what: "move" });
      expect(await sub(schedule.id)).toMatchObject({ then_plan_id: teens });
      await schedule.ending(false);
      await sweep();
      expect(await step(schedule.id)).toMatchObject({ state: "told", resume_asked_at: null });
      expect(await resumeNotices(id)).toBe(0);
      // Ended by the family later, the ordinary way: the move goes.
      await schedule.ending(true);
      await sweep();
      expect(await step(schedule.id)).toMatchObject({ state: "cancelled" });
      expect(await sub(schedule.id)).toMatchObject({ then_plan_id: null });
    });

    it("asks to keep it going though the end was asked for a moment before", async () => {
      const { schedule, move } = await ending();
      await schedule.ending(false);
      await move();
      expect(asks("resumeSubscription", schedule.id)).toHaveLength(1);
    });

    it("tells staff when the provider can't be asked, and keeps the choice", async () => {
      const { schedule, id, move } = await ending();
      payments.gw.nextResume = "throw";
      await move();
      expect(await resumeNotices(id)).toBeGreaterThan(0);
      await sweep();
      expect(await step(schedule.id)).toMatchObject({ state: "told", what: "move" });
      const before = await resumeNotices(id);
      env.now = plusDays(env.now, 1 / 24);
      payments.gw.nextResume = "refused";
      await run("family.tooOldAnswer", { id, what: "keep" }, staff());
      expect(await resumeNotices(id)).toBe(before * 2);
      expect(await step(schedule.id)).toMatchObject({ state: "kept" });
      expect(asks("resumeSubscription", schedule.id)).toHaveLength(2);
    });

    it("sends a parent who presses Resume to the choice, and takes staff's as the answer", async () => {
      const { schedule } = await ending();
      const resume = (ctx: ReturnType<typeof staff> | ReturnType<typeof as>) =>
        run("subscription.resume", { id: schedule.id }, ctx);
      const refused = await refusal(resume(as(parent)));
      expect(refused).toMatchObject({ code: "conflict", details: { rule: "too_old_ends" } });
      expect(refused.message).toMatch(
        /^Leo turns 13 on .*To choose another plan, open Family in your account\.$/,
      );
      expect(asks("resumeSubscription", schedule.id)).toEqual([]);
      // Refused by the provider: nothing changed, so it isn't taken as the answer.
      payments.gw.nextResume = "refused";
      expect(await refusal(resume(staff()))).toMatchObject({
        details: { rule: "provider_refused" },
      });
      expect(await step(schedule.id)).toMatchObject({ state: "told" });
      await resume(staff());
      await schedule.ending(false);
      const before = asks("cancelSubscription", schedule.id).length;
      await sweep();
      expect(await step(schedule.id)).toMatchObject({ state: "kept", answered_by: admin.id });
      expect(asks("cancelSubscription", schedule.id)).toHaveLength(before);
    });
  });

  it("asks the family, keeps the plan when nobody answers, and tells staff", async () => {
    const { schedule, plan } = await junior(undefined);
    await days(schedule, 14);
    expect(await step(schedule.id)).toMatchObject({ what: "ask", state: "told" });
    expect(sentTo(parent.email)[0]?.text).toMatch(/choose what happens then/);
    await days(schedule, 28);
    expect(await step(schedule.id)).toMatchObject({ state: "kept" });
    expect(await sub(schedule.id)).toMatchObject({ plan_id: plan, then_plan_id: null });
    expect(await told(`family.too_old_kept:${(await step(schedule.id))?.id}`)).toBe(1);
  });

  it("does what the family chose: only a plan that fits the age, from the birthday", async () => {
    const { schedule, teens, price, plan } = await junior(undefined);
    await days(schedule, 14);
    const id = (await step(schedule.id))?.id;
    const { options } = await run<{ options: { planId: string; priceId: string }[] }>(
      "me.family.tooOldOptions",
      { id },
      as(parent),
    );
    expect(options.map((o) => o.planId)).toContain(teens);
    expect(options.map((o) => o.planId)).not.toContain(plan);
    expect(
      await refusal(run("me.family.tooOldAnswer", { id, what: "move", planId: plan }, as(parent))),
    ).toMatchObject({ code: "invalid_input" });
    await run(
      "me.family.tooOldAnswer",
      { id, what: "move", planId: teens, priceId: price },
      as(parent),
    );
    expect(await sub(schedule.id)).toMatchObject({ then_plan_id: teens });
    // Staff may still keep them where they are.
    await run("family.tooOldAnswer", { id, what: "keep" }, staff());
    expect(await sub(schedule.id)).toMatchObject({ then_plan_id: null, moves_at: null });
    expect(await step(schedule.id)).toMatchObject({ state: "kept" });
  });

  it("asks when there is nowhere to move them, and forgets a birthday that was wrong", async () => {
    const { schedule, teens, leo } = await junior("move");
    await run("record.update", { object: PLAN, id: teens, values: ages(14, 17) }, context(admin));
    await days(schedule, 14);
    expect(await step(schedule.id)).toMatchObject({ what: "ask" });
    await run("person.birthDate.set", { personId: leo, birthDate: turning(10, 40) }, staff());
    await sweep();
    expect(await step(schedule.id)).toMatchObject({ state: "cancelled" });
  });
});

describe("turning 18", () => {
  it("tells both before, ends the parent's access on the day, and keeps it on a yes", async () => {
    const sam = await createBuyer(admin, unique("grown"));
    const personId = sam.principal.personId;
    await run("person.birthDate.set", { personId, birthDate: turning(18, 10) }, staff());
    await link(parent, personId);
    expect(await sweep()).toMatchObject({ ended: 0 });
    expect(sentTo(parent.email).at(-1)?.subject).toMatch(/turns 18 on/);
    expect(sentTo(sam.email).at(-1)?.subject).toMatch(/^You turn 18 on/);
    const count = mail.delivered.length;
    await sweep();
    expect(mail.delivered.length).toBe(count);
    expect((await view(parent)).children[0]?.turns18On).toBeTruthy();

    // The birthday comes. Nothing has to run for the parent to read nothing.
    await run("person.birthDate.set", { personId, birthDate: turning(18, -1) }, staff());
    expect((await view(parent)).children).toEqual([]);
    expect((await refusal(run("me.family.remove", { personId }, as(parent)))).code).toBe(
      "not_found",
    );
    await sweep();
    expect(sentTo(parent.email).at(-1)?.subject).toMatch(/is 18 now/);
    const guardianId = parent.principal.personId;
    expect((await view(sam)).self).toMatchObject({
      mayChoose: true,
      parents: [{ personId: guardianId, access: "ended", kept: false }],
    });
    const keep = (yes: boolean) => run("me.family.keepParent", { guardianId, keep: yes }, as(sam));
    await keep(true);
    expect((await view(parent)).children).toMatchObject([{ personId, kept: true }]);
    await sweep();
    expect((await view(parent)).children).toHaveLength(1);
    await keep(false);
    expect((await view(parent)).children).toEqual([]);
  });

  it("asks staff whether a grown child agreed before linking one", async () => {
    const sam = await teen(20);
    const dependantId = sam.principal.personId;
    const add = (values = {}) =>
      run(
        "person.link.add",
        { guardianId: parent.principal.personId, dependantId, ...values },
        staff(),
      );
    expect(await refusal(add())).toMatchObject({ details: { rule: "grown_agrees" } });
    await add({ grownAgreed: true });
    expect((await view(parent)).children).toMatchObject([{ personId: dependantId, kept: true }]);
  });

  it("is nobody's to choose before then, nor for a link staff ended", async () => {
    const sam = await teen(15);
    const { id } = await link(parent, sam.principal.personId);
    const keep = () =>
      run("me.family.keepParent", { guardianId: parent.principal.personId, keep: true }, as(sam));
    expect(await refusal(keep())).toMatchObject({ details: { rule: "family_not_grown" } });
    await run("person.link.end", { id }, staff());
    expect((await refusal(keep())).code).toBe("not_found");
  });
});

describe("a merge and an erase", () => {
  it("moves what the family asked and signed to the survivor", async () => {
    await settings({ parentSigns: true });
    const leo = await child({ note: "Fixture" });
    await run(
      "me.family.sign",
      { personId: leo, typedName: "Fixture Parent", relationship: "Mother" },
      as(parent),
    );
    const twin = await run<{ id: string }>("person.create", { givenName: "Leo" }, staff());
    await run("person.merge", { survivorId: twin.id, mergedId: leo }, staff());
    expect((await view(parent)).children).toMatchObject([
      { personId: twin.id, signing: { state: "signed" } },
    ]);
  });

  it("erases the child, and leaves what the parent paid", async () => {
    const leo = await child({ note: "Fixture" });
    const plan = await newPlan("Junior");
    await newPrice(plan, 40);
    const { id } = await join(plan, leo);
    await run("person.erase", { id: leo }, staff());
    for (const table of ["core_family_request", "core_guardian_signing", "core_age_step"]) {
      const row = await rawSql.first<{ n: number }>(
        `SELECT count(*) AS n FROM ${table} WHERE person_id = ?`,
        leo,
      );
      expect(Number(row?.n), table).toBe(0);
    }
    const [order] = await rawSql.all<Record<string, unknown>>(
      "SELECT person_id, for_person_id, paid FROM core_order WHERE subscription_id = ?",
      id,
    );
    expect(order).toMatchObject({ person_id: parent.principal.personId, for_person_id: null });
    expect(Number(order?.paid)).toBe(4000);
  });
});

describe("erasing someone who signed from a link", () => {
  it("takes their name and address off the signature and the emails, and leaves it signed", async () => {
    await settings({ parentSigns: true });
    const sam = await teen(15);
    const kit = await teen(15);
    const mum = await createBuyer(admin, unique("mum"));
    const ask = (by: Buyer) =>
      run("me.family.askToSign", { name: "Fixture Mum", email: mum.email }, as(by));
    await ask(sam);
    const [, id, token] =
      /\/sign\/([^?]+)\?token=([0-9a-f]{64})/.exec(sentTo(mum.email).at(-1)?.text ?? "") ?? [];
    await run(
      "signing.sign",
      { id, token, typedName: "Fixture Mum", relationship: "Mother" },
      visitor(),
    );
    await ask(kit);
    await run("person.erase", { id: mum.principal.personId }, staff());
    const signing = (buyer: Buyer) =>
      rawSql.first(
        "SELECT state, signer_name, signer_email, token_hash FROM core_guardian_signing WHERE person_id = ?",
        buyer.principal.personId,
      );
    const gone = { signer_name: "Erased", signer_email: null, token_hash: null };
    expect(await signing(sam)).toEqual({ state: "signed", ...gone });
    expect(await signing(kit)).toEqual({ state: "cancelled", ...gone });
    expect(
      await rawSql.all("SELECT id FROM core_family_mail WHERE to_address = ?", mum.email),
    ).toEqual([]);
    expect((await view(sam)).self.signing.state).toBe("signed");
    expect((await view(kit)).self.signing.state).toBe("needed");
  });
});

describe("the emails", () => {
  it("cost one read when nothing is due", async () => {
    expect(
      await sendFamilyMail({ db: db.query, integrations: runtime, clock }, { waiting: false }),
    ).toMatchObject({ sent: 0, waiting: 0 });
  });
});
