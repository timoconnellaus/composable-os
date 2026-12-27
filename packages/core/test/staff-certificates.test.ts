// Stage 186 (ADRs 2460 and 2461): certificates staff hold, and where staff work. On a fixture of
// classes at locations, whose coach profile holds the staff account, made by hand or by a weekly
// series. Held here: a certificate counts once somebody else has checked it; one that ends on
// Friday stops its coach on Saturday's class when the business says so, and warns otherwise; a
// class they already have keeps them and is listed; nobody but the person and whoever rosters
// learns a date, a number or a file; the reminders go once each; a manager at one location changes
// nothing at another. Every clock is injected.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invoke,
  MAIN_LOCATION_ID,
  resolveActingUser,
  runRecurringDue,
  runStaffingDue,
} from "../src/index.ts";
import { outside, PUBLIC } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { auditChanges, context, createUser, db, unique } from "./helpers.ts";

const ext = extId("cert");
const COACH = `${ext}.coach`;
const KIND = `${ext}.kind`;
const SERIES = `${ext}.series`;
const KLASS = `${ext}.klass`;
const GRANT = `${ext}:manage`;

const text = (label: string) => ({ type: "text", label }) as const;
const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((value) => ({
  value,
  label: value,
}));
const fixture = manifest(ext, {
  objects: {
    coach: {
      label: "Coach",
      plural: "Coaches",
      titleField: "name",
      fields: { name: text("Name"), user: { type: "user", label: "Staff account" } },
      unique: [{ fields: ["user"] }],
      public: { read: ["name"] },
    },
    kind: {
      label: "Class type",
      plural: "Class types",
      titleField: "name",
      fields: {
        name: text("Name"),
        ageFrom: { type: "number", label: "From" },
        ageTo: { type: "number", label: "To" },
        ageIn: {
          type: "select",
          label: "In",
          options: [
            { value: "years", label: "Years" },
            { value: "months", label: "Months" },
          ],
        },
      },
      ages: { from: "ageFrom", to: "ageTo", in: "ageIn" },
    },
    series: {
      label: "Series",
      plural: "Series",
      titleField: "name",
      fields: {
        name: text("Name"),
        weekdays: { type: "multiSelect", label: "Weekdays", options: days },
        time: text("Time"),
        length: { type: "number", label: "Length" },
        firstDate: { type: "date", label: "First date" },
        lastDate: { type: "date", label: "Last date" },
        timezone: { type: "timezone", label: "Time zone" },
        coach: { type: "relation", label: "Coach", to: `${ext}.coach` },
        kind: { type: "relation", label: "Kind", to: `${ext}.kind` },
      },
      recurring: {
        generates: "klass",
        link: "series",
        rule: {
          weekdays: "weekdays",
          time: "time",
          length: "length",
          from: "firstDate",
          until: "lastDate",
          zone: "timezone",
        },
        into: { starts: "startsAt", ends: "endsAt", zone: "timezone", changed: "changed" },
        copy: { coach: "coach", kind: "kind", name: "name" },
        cancel: "cancelled",
        horizonDays: 14,
      },
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: text("Name"),
        series: { type: "relation", label: "Series", to: `${ext}.series`, readOnly: true },
        kind: { type: "relation", label: "Kind", to: `${ext}.kind` },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        timezone: { type: "timezone", label: "Time zone" },
        coach: { type: "relation", label: "Coach", to: `${ext}.coach` },
        location: { type: "relation", label: "Location", to: "location" },
        changed: { type: "boolean", label: "Changed", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "cancelled", by: ["staff", "host"], final: true }],
      },
      located: { field: "location" },
      staffed: {
        who: { field: "coach", account: "user" },
        starts: "startsAt",
        ends: "endsAt",
        zone: "timezone",
        kind: "kind",
        live: ["scheduled"],
        pattern: { link: "series", who: "coach" },
      },
    },
  },
} as never);

/** Monday 1 June 2026, 08:00 UTC. The Friday is the 5th and the Saturday the 6th. */
const NOW = "2026-06-01T08:00:00.000Z";
const FRI = "2026-06-05";
const SAT = "2026-06-06";
let admin: ActingUser;
let extUser: ActingUser;
let manager: ActingUser;

const as = (user: ActingUser, now = NOW) => context(user, { clock: () => new Date(now) });
const OPERATIONS = [
  ...["asked", "save", "remove", "team", "person", "hold", "check", "show", "drop", "shown"].map(
    (verb) => `staffing.certificates.${verb}`,
  ),
  "staffing.assign",
  "staffing.candidates",
  "staffing.check",
  "staffing.week",
];
type Flags = { actor?: string; now?: string; personApproves?: boolean };
/** A call from a shipped pack's tool run called for `user` (staffing-offers.test.ts). */
const tool = (user: ActingUser, flags: Flags = {}) =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(flags.now ?? NOW),
    extension: {
      id: ext,
      permissions: { operations: OPERATIONS, objects: {} } as never,
      tool: {
        name: "certificates",
        humanOnly: !flags.personApproves,
        ...(flags.personApproves ? { personApproves: true } : {}),
        permission: "rostering:team",
        calledBy: { account: user.id, actor: flags.actor ?? "human" },
      },
    },
  });

async function settings(value: Record<string, unknown>) {
  await rawSql.run("DELETE FROM core_extension_settings WHERE extension_id = ?", ext);
  await rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
    ext,
    JSON.stringify(value),
    NOW,
    admin.id,
  );
}

const create = async (object: string, values: Record<string, unknown>, by = admin) =>
  (await invoke("record.create", { object, values }, as(by))) as {
    id: string;
    warnings?: { code: string; message: string }[];
  };
async function coach(name: string) {
  const user = await createUser("member");
  await rawSql.run("UPDATE core_user SET name = ? WHERE id = ?", name, user.id);
  return { user, profile: (await create(COACH, { name, user: user.id })).id };
}
const kind = async (name: string, ages: Record<string, number> = {}) =>
  (await create(KIND, { name: unique(name), ...ages })).id;
const klass = (
  kindId: string,
  coachId: string | null,
  date: string,
  options: { by?: ActingUser; location?: string; time?: string } = {},
) =>
  create(
    KLASS,
    {
      name: `Class ${date}`,
      kind: kindId,
      coach: coachId,
      startsAt: `${date}T${options.time ?? "10:00"}:00.000Z`,
      endsAt: `${date}T${options.time ?? "10:00"}:59.000Z`,
      timezone: "UTC",
      location: options.location ?? MAIN_LOCATION_ID,
    },
    options.by,
  );

/** A certificate the business needs for these kinds of work. */
const ask = async (name: string, kinds: string[], extra: Record<string, unknown> = {}) =>
  (
    await invoke(
      "staffing.certificates.save",
      {
        name: unique(name),
        needed: true,
        lastsMonths: null,
        needs: kinds.map((id) => ({ object: KIND, id })),
        ...extra,
      },
      tool(admin),
    )
  ).id;
const hold = (
  by: ActingUser,
  certificate: string,
  values: Record<string, unknown> = {},
  now = NOW,
) => invoke("staffing.certificates.hold", { certificate, ...values } as never, tool(by, { now }));
const person = (reader: ActingUser, account?: string) =>
  invoke("staffing.certificates.person", account ? { account } : {}, tool(reader));
const team = (reader = admin) => invoke("staffing.certificates.team", {}, tool(reader));
const noticesTo = (user: ActingUser) =>
  rawSql.all<{ title: string; body: string | null; human_only: boolean }>(
    "SELECT title, body, human_only FROM core_notifications WHERE user_id = ? ORDER BY title",
    user.id,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await reconcile(fixture, NOW);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      label: "Roster",
      grantable: [GRANT],
      restricted: [GRANT],
      permissions: { operations: ["staffing.certificates.shown"], objects: {} },
      roles: {
        coach: {
          label: "Coach",
          description: "Their own certificates.",
          permissions: ["rostering:team"],
          read: [],
          uploads: true,
        },
      },
      tools: { coach: { audiences: ["customer", "public"], risk: "read" } },
      staffing: {
        rosters: GRANT,
        settings: {
          certificateRule: "rule",
          certificateRemindFirst: "first",
          certificateRemindLast: "last",
        },
      },
      settings: { rule: { default: "warn" }, first: { default: 60 }, last: { default: 14 } },
    }),
    admin.id,
    NOW,
    NOW,
  );
  manager = await createUser("member");
  await rawSql.run("UPDATE core_user SET name = 'Sam' WHERE id = ?", manager.id);
  await invoke("user.setManager", { id: manager.id, manager: true }, as(admin));
}, 60_000);

describe("a certificate that ends on Friday", () => {
  it("can't be put on Saturday's children's class when the business says so", async () => {
    const children = await kind("Little Movers", { ageFrom: 5, ageTo: 9 });
    const mei = await coach("Mei");
    const check = await ask("Working with children", [children]);
    await hold(admin, check, { account: mei.user.id, until: FRI });

    await settings({ rule: "block" });
    // Friday's is covered, its last day included.
    expect((await klass(children, mei.profile, FRI)).warnings).toBeUndefined();
    await expect(klass(children, mei.profile, SAT)).rejects.toMatchObject({
      code: "conflict",
      details: { rule: "certificate" },
      message: expect.stringMatching(
        /^Mei can't be put on this class\. Mei's .* runs out on 5 Jun 2026\.$/,
      ),
    });
    // Nor by changing a class that is there, by hand or through the roster.
    const open = (await klass(children, null, SAT)).id;
    await expect(
      invoke(
        "record.update",
        { object: KLASS, id: open, values: { coach: mei.profile } },
        as(admin),
      ),
    ).rejects.toMatchObject({ details: { rule: "certificate" } });
    await expect(
      invoke("staffing.assign", { object: KLASS, id: open, account: mei.user.id }, tool(admin)),
    ).rejects.toMatchObject({ details: { rule: "certificate" } });
    const { people } = await invoke(
      "staffing.candidates",
      { object: KLASS, id: open },
      tool(admin),
    );
    expect(people.find((p) => p.account === mei.user.id)).toMatchObject({
      eligible: false,
      blocked: true,
      warnings: [{ code: "certificate" }],
    });
    // A class that doesn't ask for it takes them.
    expect(
      (await klass(await kind("Strength"), mei.profile, SAT, { time: "14:00" })).warnings,
    ).toBeUndefined();
    // The new one, checked, puts it right.
    await hold(admin, check, { account: mei.user.id, from: SAT });
    await invoke("staffing.assign", { object: KLASS, id: open, account: mei.user.id }, tool(admin));
  });

  it("is a warning otherwise, told to whoever rosters and the coach, and to nobody else", async () => {
    await settings({ rule: "warn" });
    const k = await kind("Juniors");
    const leo = await coach("Jo");
    const aid = await ask("First aid", [k]);
    await hold(admin, aid, { account: leo.user.id, until: FRI });
    const made = await klass(k, leo.profile, SAT);
    expect(made.warnings).toMatchObject([
      { code: "certificate", message: expect.stringContaining("runs out on 5 Jun 2026") },
    ]);
    const desk = await createUser("member");
    const sees = await invoke(
      "record.update",
      { object: KLASS, id: made.id, values: { startsAt: `${SAT}T09:30:00.000Z` } },
      as(desk),
    ).catch((error) => error);
    expect(JSON.stringify(sees)).not.toContain("5 Jun");
  });

  it("tells somebody who doesn't roster only that they can't", async () => {
    // The fixture's pack declares who rosters, and an ordinary member isn't one of them.
    await settings({ rule: "block" });
    const k = await kind("Teens");
    const kai = await coach("Kai");
    const insurance = await ask("Insurance", [k]);
    await hold(admin, insurance, { account: kai.user.id, until: FRI });
    const desk = await createUser("member");
    // They put nobody on a class, but may move one: from Friday, which Kai's covers, to Saturday.
    const made = (await klass(k, kai.profile, FRI)).id;
    const move = (by: ActingUser) =>
      invoke(
        "record.update",
        {
          object: KLASS,
          id: made,
          values: { startsAt: `${SAT}T10:00:00.000Z`, endsAt: `${SAT}T10:59:00.000Z` },
        },
        as(by),
      );
    const refusal = await move(desk).catch((error) => error);
    expect(refusal.message).toBe("Kai can't be put on this class. Ask whoever rosters.");
    expect(refusal.details).toEqual({ rule: "certificate", account: kai.user.id });
    // Whoever rosters reads why, and the audit log, which others and an assistant read, does not.
    await expect(move(admin)).rejects.toMatchObject({
      message: expect.stringMatching(/^Kai can't be put on this class\. Kai's Insurance.* 5 Jun/),
    });
    const kept = await rawSql.all(
      "SELECT error FROM core_audit WHERE operation = 'record.update' AND error::text LIKE ?",
      `%${kai.user.id}%`,
    );
    expect(kept.length).toBeGreaterThan(0);
    expect(JSON.stringify(kept)).not.toMatch(/Insurance|5 Jun/);
  });

  it("tells an assistant of whoever rosters that one is lacked, never which or when", async () => {
    await settings({ rule: "warn" });
    const k = await kind("Toddlers");
    const noa = await coach("Noa");
    const aid = await ask("First aid", [k]);
    await hold(admin, aid, { account: noa.user.id, until: FRI });
    const ai = (name: string, input: Record<string, unknown>) =>
      invoke(
        name as never,
        input as never,
        tool(admin, { actor: "assistant", personApproves: true }),
      );
    const LACKS = "Noa lacks a certificate this needs.";
    const bare = (answer: unknown) => {
      expect(JSON.stringify(answer)).toContain(LACKS);
      expect(JSON.stringify(answer)).not.toMatch(/First aid|5 Jun|runs out|2026-06-05/);
    };
    const open = (await klass(k, null, SAT)).id;
    const shift = { object: KLASS, id: open };
    // Asked first, listed, and in the answer to the write.
    bare(await ai("staffing.check", { ...shift, account: noa.user.id }));
    bare(await ai("staffing.candidates", shift));
    bare(await ai("staffing.assign", { ...shift, account: noa.user.id }));
    bare(await ai("staffing.week", { from: SAT, to: SAT }));
    const values = { startsAt: `${SAT}T09:30:00.000Z` };
    const asAssistant = context(admin, { actor: "assistant", clock: () => new Date(NOW) });
    bare(await invoke("record.update", { object: KLASS, id: open, values }, asAssistant));
    // A person reads the date in each of them.
    for (const read of [
      invoke("staffing.check", { ...shift, account: noa.user.id }, tool(admin)),
      invoke("staffing.candidates", shift, tool(admin)),
      invoke("staffing.week", { from: SAT, to: SAT }, tool(admin)),
    ]) {
      expect(JSON.stringify(await read)).toContain("5 Jun 2026");
    }
    // The refusal, where the business says they can't.
    await settings({ rule: "block" });
    const second = (await klass(k, null, SAT, { time: "15:00" })).id;
    for (const refused of [
      () => ai("staffing.assign", { object: KLASS, id: second, account: noa.user.id }),
      () =>
        invoke(
          "record.update",
          { object: KLASS, id: second, values: { coach: noa.profile } },
          asAssistant,
        ),
    ]) {
      const error = await refused().catch((e: unknown) => e);
      expect(error).toMatchObject({
        message: `Noa can't be put on this class. ${LACKS}`,
        details: { rule: "certificate", account: noa.user.id },
      });
      expect(JSON.stringify(error)).not.toContain(aid);
    }
    // Nor from the audit log, whoever made the call.
    const log = await rawSql.all(
      "SELECT * FROM core_audit WHERE user_id IN (?, ?)",
      admin.id,
      extUser.id,
    );
    expect(JSON.stringify(log)).not.toMatch(/5 Jun|runs out/);
  });
});

describe("what counts", () => {
  it("is what somebody else has checked: a coach's own waits, and a nice-to-have never stops", async () => {
    await settings({ rule: "block" });
    const k = await kind("Boxing");
    const ana = await coach("Ana");
    const aid = await ask("First aid", [k]);
    await ask("Coaching", [k], { needed: false });
    const mine = await hold(ana.user, aid, { number: "FA-1", until: "2027-03-03" });
    expect(mine.checked).toBe(false);
    await expect(klass(k, ana.profile, SAT)).rejects.toMatchObject({
      message: expect.stringContaining("has not been checked yet"),
    });
    // Not by themselves, and not by somebody who doesn't roster.
    await expect(
      invoke("staffing.certificates.check", { id: mine.id }, tool(ana.user)),
    ).rejects.toMatchObject({ code: "forbidden" });
    await invoke("staffing.certificates.check", { id: mine.id }, tool(manager));
    expect((await klass(k, ana.profile, SAT)).warnings).toBeUndefined();
    const read = await person(ana.user);
    expect(read.held).toMatchObject([
      { number: "FA-1", until: "2027-03-03", checkedBy: "Sam", shown: false },
    ]);
    // Once checked it is not theirs to change or delete.
    await expect(hold(ana.user, aid, { id: mine.id, until: "2030-01-01" })).rejects.toMatchObject({
      details: { rule: "certificate_checked" },
    });
    await expect(
      invoke("staffing.certificates.drop", { id: mine.id }, tool(ana.user)),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("a business starts with some that nobody needs, and starting again adds nothing", async () => {
    const names = [`First aid ${ext}`, `CPR ${ext}`];
    expect((await invoke("staffing.certificates.start", { names }, as(admin))).added).toEqual(
      names,
    );
    expect((await invoke("staffing.certificates.start", { names }, as(admin))).added).toEqual([]);
    const { certificates, maySet } = await invoke("staffing.certificates.asked", {}, tool(admin));
    expect(maySet).toBe(true);
    expect(certificates.filter((c) => names.includes(c.name))).toMatchObject([
      { needed: false, lastsMonths: null, needs: [] },
      { needed: false, lastsMonths: null, needs: [] },
    ]);
    await expect(
      invoke("staffing.certificates.start", { names }, as(manager)),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("can be asked of a role, whatever the class", async () => {
    await settings({ rule: "block" });
    const k = await kind("Yoga");
    const cam = await coach("Cam");
    const cpr = await ask("CPR", [], { needs: [{ object: "role", id: "member" }] });
    await expect(klass(k, cam.profile, SAT)).rejects.toMatchObject({
      message: expect.stringContaining("Cam has no CPR"),
    });
    await invoke("staffing.certificates.remove", { id: cpr }, tool(admin));
    expect((await klass(k, cam.profile, SAT)).id).toBeTruthy();
  });

  it("only whoever rosters says what is asked for, and a person applies it", async () => {
    const ana = await coach("Ada");
    const save = { name: unique("X"), needed: true, lastsMonths: 12, needs: [] };
    await expect(invoke("staffing.certificates.save", save, tool(ana.user))).rejects.toMatchObject({
      details: { rule: "rostering" },
    });
    await expect(
      invoke("staffing.certificates.save", save, as(admin) as never),
    ).rejects.toMatchObject({ code: "unknown_operation" });
    await expect(
      invoke(
        "staffing.certificates.save",
        { ...save, needs: [{ object: KIND, id: "nothing" }] },
        tool(admin),
      ),
    ).rejects.toMatchObject({ code: "not_found" });
    const asked = await invoke("staffing.certificates.asked", {}, tool(ana.user));
    expect(asked).toMatchObject({ rosters: false, kinds: [], roles: [] });
    const all = await invoke("staffing.certificates.asked", {}, tool(admin));
    expect(all.kinds.find((x) => x.name.startsWith("Little Movers"))?.children).toBe(true);
    expect(all.kinds.find((x) => x.name.startsWith("Strength"))?.children).toBe(false);
  });
});

describe("the classes they already have", () => {
  it("keep them, can still be changed, and are listed for a stand-in", async () => {
    await settings({ rule: "block" });
    const k = await kind("Gymnastics");
    const tia = await coach("Tia");
    const before = await klass(k, tia.profile, SAT);
    const aid = await ask("First aid", [k]);
    await invoke(
      "record.update",
      { object: KLASS, id: before.id, values: { name: "Renamed" } },
      as(admin),
    );
    await invoke(
      "record.update",
      { object: KLASS, id: before.id, values: { startsAt: `${SAT}T09:45:00.000Z` } },
      as(admin),
    );
    const list = await team(manager);
    expect(list.standIns.find((s) => s.id === before.id)).toMatchObject({
      name: "Tia",
      why: [expect.stringContaining("Tia has no First aid")],
    });
    expect(
      list.people
        .find((p) => p.account === tia.user.id)
        ?.certificates.find((c) => c.certificate === aid),
    ).toMatchObject({ needed: true, state: "missing" });
    // It is the reader's own: they see what they need, and their class.
    expect((await person(tia.user)).standIns.map((s) => s.id)).toEqual([before.id]);
  });

  it("a series makes a date without them, and whoever rosters is told", async () => {
    await settings({ rule: "block" });
    const k = await kind("Tumbling");
    const ola = await coach("Ola");
    const aid = await ask("First aid", [k]);
    await hold(admin, aid, { account: ola.user.id, until: "2026-06-10" });
    const series = await create(SERIES, {
      name: unique("Weekly"),
      weekdays: ["mon"],
      time: "18:00",
      length: 60,
      firstDate: "2026-06-08",
      timezone: "UTC",
      coach: ola.profile,
      kind: k,
    });
    await runRecurringDue(db, { clock: () => new Date(NOW) });
    const { items } = await invoke(
      "record.list",
      { object: KLASS, filter: { field: "series", op: "eq", value: series.id } } as never,
      as(admin),
    );
    const byDate = new Map(
      (items as unknown as { values: { startsAt: string; coach: string | null } }[]).map((i) => [
        i.values.startsAt.slice(0, 10),
        i.values.coach,
      ]),
    );
    expect(byDate.get("2026-06-08")).toBe(ola.profile);
    expect(byDate.get("2026-06-15")).toBeNull();
    expect((await noticesTo(manager)).some((n) => n.title.includes("2026-06-15"))).toBe(true);
  });
});

describe("who reads one", () => {
  it("its holder and whoever rosters; members read the names a coach shows, and nothing more", async () => {
    await settings({ rule: "warn" });
    const kit = await coach("Kit");
    const aid = await ask("First aid", []);
    const cpr = await ask("CPR", []);
    const old = await ask("Insurance", []);
    const one = await hold(admin, aid, {
      account: kit.user.id,
      number: "SECRET-7",
      until: "2027-03-03",
    });
    const wait = await hold(kit.user, cpr, { until: "2027-03-03" });
    const ended = await hold(admin, old, { account: kit.user.id, until: "2026-05-01" });
    const shown = () =>
      invoke(
        "staffing.certificates.shown",
        { object: COACH, ids: [kit.profile] },
        outside(PUBLIC, { tool: { extension: ext, tool: "coach" }, clock: () => new Date(NOW) }),
      );
    // Nothing until they choose to.
    expect(await shown()).toEqual({ items: [{ id: kit.profile, names: [] }] });
    for (const { id } of [one, wait, ended]) {
      await invoke("staffing.certificates.show", { id, shown: true }, tool(kit.user));
    }
    const answer = await shown();
    expect(answer.items[0]?.names).toEqual([expect.stringContaining("First aid")]);
    expect(JSON.stringify(answer)).not.toMatch(/2027|SECRET|fil_/);
    // Only they choose.
    await expect(
      invoke("staffing.certificates.show", { id: one.id, shown: false }, tool(admin)),
    ).rejects.toMatchObject({ code: "forbidden" });
    // Another coach learns nothing, and neither does an assistant.
    const other = await coach("Other");
    await expect(person(other.user, kit.user.id)).rejects.toMatchObject({ code: "forbidden" });
    await expect(team(other.user)).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      invoke("staffing.certificates.check", { id: one.id }, tool(other.user)),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      invoke("staffing.certificates.person", {}, tool(kit.user, { actor: "assistant" })),
    ).rejects.toMatchObject({ details: { rule: "human_only" } });
    // Nor does the audit log keep a number or a date.
    const kept = JSON.stringify([
      await rawSql.all("SELECT * FROM core_audit WHERE operation LIKE 'staffing.certificates.%'"),
      await auditChanges(one.id).catch(() => null),
    ]);
    expect(kept).not.toContain("SECRET-7");
    expect(kept).not.toContain("2027-03-03");
  });
});

describe("a certificate's file", () => {
  const store = new Map<string, Uint8Array>();
  const media = {
    put: async (key: string, bytes: Uint8Array) => void store.set(key, bytes),
    get: async () => null,
    delete: async () => {},
  };
  const pdf = new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n",
  );
  const upload = async (user: ActingUser) =>
    (
      await invoke("file.upload", { name: "My certificate.pdf" }, {
        ...as(user),
        media,
        upload: { bytes: pdf },
      } as never)
    ).id;
  const serve = (user: ActingUser, id: string) => invoke("file.serve", { id }, as(user));
  const notFound = { code: "not_found" };

  it("is served to its holder, a fixed role's included, and to whoever rosters, and to nobody else", async () => {
    const aid = await ask("First aid", []);
    const pia = await coach("Pia");
    await invoke("user.setPackRole", { id: pia.user.id, role: `${ext}.coach` }, as(admin));
    const file = await upload(pia.user);
    // Waiting for its certificate, it is nobody's to read.
    await expect(serve(pia.user, file)).rejects.toMatchObject(notFound);
    // Only what you uploaded yourself.
    const other = await coach("Quinn");
    await expect(hold(other.user, aid, { file })).rejects.toMatchObject({
      details: { rule: "file_not_found" },
    });
    const one = await hold(pia.user, aid, { file, until: "2027-03-03" });
    expect((await serve(pia.user, file)).filename).toBe("My certificate.pdf");
    expect((await serve(manager, file)).id).toBe(file);
    expect((await serve(admin, file)).id).toBe(file);
    await expect(serve(other.user, file)).rejects.toMatchObject(notFound);
    // A read of somebody else's is kept in the log; its name is not.
    const log = JSON.stringify(
      await rawSql.all(
        "SELECT * FROM core_audit WHERE operation = 'file.serve' AND user_id = ?",
        manager.id,
      ),
    );
    expect(log).toContain(file);
    expect(log).not.toContain("My certificate");
    // A new one takes its place, and deleting the certificate deletes it.
    const better = await upload(pia.user);
    await hold(pia.user, aid, { id: one.id, file: better, until: "2027-03-03" });
    await expect(serve(pia.user, file)).rejects.toMatchObject(notFound);
    await invoke("staffing.certificates.drop", { id: one.id }, tool(pia.user));
    await expect(serve(pia.user, better)).rejects.toMatchObject(notFound);
    expect(
      await rawSql.all("SELECT id FROM core_record_file WHERE id IN (?, ?)", file, better),
    ).toHaveLength(0);
  });

  it("a fixed role that uploads is served nothing but its own certificates", async () => {
    const rio = await coach("Rio");
    await invoke("user.setPackRole", { id: rio.user.id, role: `${ext}.coach` }, as(admin));
    const note = await upload(admin);
    await rawSql.run(
      "UPDATE core_record_file SET object_type = ?, record_id = 'x', field = 'photo', attached_at = ? WHERE id = ?",
      KLASS,
      NOW,
      note,
    );
    await expect(serve(rio.user, note)).rejects.toMatchObject(notFound);
  });
});

describe("reminders", () => {
  it("go at 60 and 14 days, once each, to the person and whoever rosters where they work", async () => {
    await settings({});
    const second = await invoke(
      "location.create",
      { name: unique("North"), timezone: "UTC" },
      as(admin),
    );
    const there = await createUser("member");
    await invoke("user.setManager", { id: there.id, manager: true }, as(admin));
    await invoke("user.setLocations", { id: there.id, locations: [second.id] }, as(admin));
    const rae = await coach("Rae");
    await invoke(
      "user.setLocations",
      { id: rae.user.id, locations: [MAIN_LOCATION_ID] },
      as(admin),
    );
    const aid = await ask("First aid", []);
    const one = await hold(admin, aid, { account: rae.user.id, until: "2027-03-03" });
    const run = (now: string) => runStaffingDue(db, { clock: () => new Date(now) });
    const mine = async () =>
      (await noticesTo(rae.user)).filter((n) => n.title.includes("runs out on 3 Mar"));
    await run("2027-01-01T09:00:00.000Z");
    expect(await mine()).toHaveLength(0);
    await run("2027-01-02T09:00:00.000Z");
    expect(await mine()).toMatchObject([{ human_only: true }]);
    await run("2027-01-02T10:00:00.000Z");
    await run("2027-01-20T09:00:00.000Z");
    expect(await mine()).toHaveLength(1);
    await run("2027-02-17T09:00:00.000Z");
    expect(await mine()).toHaveLength(2);
    // The manager who works everywhere is told; the one at the other location isn't.
    expect((await noticesTo(manager)).some((n) => `${n.title} ${n.body}`.includes("Rae's"))).toBe(
      true,
    );
    expect((await noticesTo(there)).some((n) => `${n.title} ${n.body}`.includes("Rae"))).toBe(
      false,
    );
    // One whose renewal somebody has checked is never mentioned.
    await rawSql.run("UPDATE core_staff_certificate SET reminded = '[]' WHERE id = ?", one.id);
    await hold(admin, aid, { account: rae.user.id, from: "2027-03-01", until: "2028-03-01" });
    await run("2027-02-18T09:00:00.000Z");
    expect(await mine()).toHaveLength(2);
  });

  it("a renewal nobody has checked is told to whoever rosters, not to its holder", async () => {
    await settings({});
    const bo = await coach("Bo");
    const aid = await ask("First aid", []);
    await hold(admin, aid, { account: bo.user.id, until: "2028-03-03" });
    const renewal = await hold(bo.user, aid, { from: "2028-03-01", until: "2030-03-01" });
    expect(renewal.checked).toBe(false);
    const run = (now: string) => runStaffingDue(db, { clock: () => new Date(now) });
    const told = async () =>
      (await noticesTo(manager)).filter((n) =>
        /Bo's First aid.*runs out on 3 Mar 2028\. The new one is waiting to be checked/.test(
          `${n.title} ${n.body}`.replaceAll("\n", " "),
        ),
      );
    await run("2028-01-03T09:00:00.000Z");
    expect(await told()).toHaveLength(1);
    await run("2028-01-04T09:00:00.000Z");
    expect(await told()).toHaveLength(1);
    await run("2028-02-18T09:00:00.000Z");
    expect(await told()).toHaveLength(2);
    expect((await noticesTo(bo.user)).filter((n) => n.title.includes("runs out"))).toHaveLength(0);

    // Added after both reminders have gone, it is still told, once.
    const cy = await coach("Cy");
    await hold(admin, aid, { account: cy.user.id, until: "2028-03-05" });
    await run("2028-02-21T09:00:00.000Z");
    const late = await hold(cy.user, aid, { from: "2028-03-01", until: "2030-03-01" });
    const waiting = async () =>
      (await noticesTo(manager)).filter((n) =>
        /Cy's First aid[^\n]*waiting to be checked/.test(`${n.title} ${n.body}`),
      );
    expect(await waiting()).toHaveLength(0);
    await run("2028-02-22T09:00:00.000Z");
    await run("2028-02-23T09:00:00.000Z");
    expect(await waiting()).toHaveLength(1);
    // Checked, neither is mentioned again.
    await invoke("staffing.certificates.check", { id: late.id }, tool(manager));
    await rawSql.run(
      "UPDATE core_staff_certificate SET reminded = '[]' WHERE account_id = ?",
      cy.user.id,
    );
    await run("2028-02-24T09:00:00.000Z");
    expect(await waiting()).toHaveLength(1);
  });
});

describe("where staff work", () => {
  it("a manager at one location can't change another's timetable", async () => {
    await settings({});
    const north = await invoke(
      "location.create",
      { name: unique("North"), timezone: "UTC" },
      as(admin),
    );
    const k = await kind("Rowing");
    const here = (await klass(k, null, FRI)).id;
    const away = (await klass(k, null, FRI, { location: north.id })).id;
    const nia = await createUser("member");
    await invoke("user.setManager", { id: nia.id, manager: true }, as(admin));
    await invoke("user.setLocations", { id: nia.id, locations: [MAIN_LOCATION_ID] }, as(admin));
    const change = (id: string, values: Record<string, unknown>, ctx = as(nia)) =>
      invoke("record.update", { object: KLASS, id, values }, ctx);
    const refused = { code: "forbidden", details: { rule: "works_at" } };

    await change(here, { name: "Mine" });
    await expect(change(away, { name: "Not mine" })).rejects.toMatchObject(refused);
    await expect(klass(k, null, SAT, { by: nia, location: north.id })).rejects.toMatchObject(
      refused,
    );
    // Nor by moving one there, taking one from there, or the Trash.
    await expect(change(here, { location: north.id })).rejects.toMatchObject(refused);
    await expect(change(away, { location: MAIN_LOCATION_ID })).rejects.toMatchObject(refused);
    await expect(
      invoke("record.delete", { object: KLASS, id: away }, as(nia)),
    ).rejects.toMatchObject(refused);
    // Nor through a pack's tool, or an assistant of theirs.
    const mei = await coach("Una");
    await expect(
      invoke("staffing.assign", { object: KLASS, id: away, account: mei.user.id }, tool(nia)),
    ).rejects.toMatchObject(refused);
    await expect(
      invoke(
        "staffing.assign",
        { object: KLASS, id: away, account: mei.user.id },
        tool(nia, { actor: "assistant", personApproves: true }),
      ),
    ).rejects.toMatchObject(refused);
    await invoke("staffing.assign", { object: KLASS, id: here, account: mei.user.id }, tool(nia));
    // They still see it, and somebody who works everywhere changes it.
    expect((await invoke("record.get", { object: KLASS, id: away }, as(nia))).id).toBe(away);
    await change(away, { name: "Theirs" }, as(admin));
    await invoke("user.setLocations", { id: nia.id, locations: [] }, as(admin));
    await change(away, { name: "Everywhere" });
  });

  it("an invite makes a manager who works where it says, once accepted", async () => {
    const email = `${unique("invited")}@staff.example`;
    const invite = await invoke(
      "user.invite",
      { email, manager: true, locations: [MAIN_LOCATION_ID] },
      // Signing in reads the real clock.
      as(admin, new Date().toISOString()),
    );
    expect(invite).toMatchObject({ manager: true, locations: [MAIN_LOCATION_ID] });
    expect(invite.permissions).toContain("orders:refund");
    const made = await resolveActingUser(context(admin).db, {
      userId: unique("sub"),
      email,
      name: "Invited",
    });
    const places = await invoke("user.places", {}, as(admin));
    expect(places.managers).toContain(made.id);
    expect(places.places).toContainEqual({ user: made.id, locations: [MAIN_LOCATION_ID] });
    await expect(
      invoke("user.invite", { email: `a${email}`, role: "admin", manager: true }, as(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("a manager starts with the day-to-day permissions, never settings or staff, and loses them with the role", async () => {
    const user = await createUser("member");
    await invoke("user.setPermissions", { id: user.id, permissions: ["stock:adjust"] }, as(admin));
    const made = await invoke("user.setManager", { id: user.id, manager: true }, as(admin));
    expect(made.permissions).toEqual(
      expect.arrayContaining(["orders:refund", GRANT, "stock:adjust"]),
    );
    expect(made.permissions.some((p) => /settings|users|pay|health/.test(p))).toBe(false);
    for (const [name, input] of [
      ["user.setManager", { id: manager.id, manager: false }],
      ["user.setLocations", { id: manager.id, locations: [] }],
      ["user.setPermissions", { id: user.id, permissions: [] }],
    ] as const) {
      await expect(invoke(name, input as never, as(user))).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    // Who is a manager is no secret from the staff, as each one's role isn't.
    expect((await invoke("user.places", {}, as(user))).managers).toContain(user.id);
    const left = await invoke("user.updateRole", { id: user.id, role: "viewer" }, as(admin));
    expect(left.permissions).toEqual(["stock:adjust"]);
    expect((await invoke("user.places", {}, as(admin))).managers).not.toContain(user.id);
    await expect(
      invoke("user.setManager", { id: admin.id, manager: true }, as(admin)),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      invoke("user.setLocations", { id: user.id, locations: ["loc_nowhere"] }, as(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});
