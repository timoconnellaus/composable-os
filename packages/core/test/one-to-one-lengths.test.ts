// Stage 152 (ADRs 2120 and 2121): one-to-one sessions of more than one length. A length is a record
// of its own: free times, the customer's check, what it costs a pass and what a give-back returns
// follow the one chosen. A session may be owed (paid when they come) only where its service allows,
// and a customer may move their own to another time, in its window, and nobody else's.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  createInvoker,
  invoke,
} from "../src/index.ts";
import { declareCustomers, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const ext = extId("lengths");
const COACH = `${ext}.coach`;
const SERVICE = `${ext}.service`;
const LENGTH = `${ext}.length`;
const PASS = `${ext}.pass`;
const APPT = `${ext}.appointment`;

type Objects = NonNullable<Parameters<typeof manifest>[1]>["objects"];

const objects = {
  coach: {
    label: "Coach",
    plural: "Coaches",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      user: { type: "user", label: "Staff account" },
    },
    public: { read: ["name"] },
  },
  service: {
    label: "Service",
    plural: "Services",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      minutes: { type: "number", label: "Length (minutes)" },
      uses: { type: "number", label: "Uses" },
      payThere: { type: "boolean", label: "Pay there" },
      owable: {
        type: "formula",
        label: "May be owed",
        expression: "coalesce(payThere, false)",
      },
    },
    public: { read: ["name", "minutes"] },
  },
  length: {
    label: "Length",
    plural: "Lengths",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      service: { type: "relation", label: "Service", to: SERVICE },
      minutes: { type: "number", label: "Minutes" },
      uses: { type: "number", label: "Uses" },
    },
    public: { read: ["name", "service", "minutes"] },
  },
  pass: {
    label: "Pass",
    plural: "Passes",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      person: { type: "relation", label: "Person", to: "person" },
      uses: { type: "number", label: "Uses" },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "active", label: "Active" },
          { value: "void", label: "Void" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "active",
      moves: [{ from: "active", to: "void", by: ["staff"], final: true }],
    },
    allowance: {
      holds: {
        person: "person",
        uses: "uses",
        per: "total",
        live: ["active"],
        spendsOn: { object: "appointment" },
      },
    },
  },
  appointment: {
    label: "Appointment",
    plural: "Appointments",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title" },
      service: { type: "relation", label: "Service", to: SERVICE },
      length: { type: "relation", label: "Length", to: LENGTH },
      coach: { type: "relation", label: "Coach", to: COACH },
      person: { type: "relation", label: "Client", to: "person" },
      startsAt: { type: "datetime", label: "Starts at", required: true },
      endsAt: { type: "datetime", label: "Ends at", required: true },
      lateAnchor: { type: "datetime", label: "Late from", readOnly: true },
      holder: { type: "text", label: "Paid from" },
      units: { type: "number", label: "Sessions used", readOnly: true },
      owes: { type: "boolean", label: "Pays there", readOnly: true },
      movedFrom: { type: "relation", label: "Moved from", to: APPT, readOnly: true },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "booked", label: "Booked" },
          { value: "cancelled", label: "Cancelled" },
          { value: "late", label: "Late" },
          { value: "moved", label: "Moved" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "booked",
      requests: { cancel: ["cancelled", "late"] },
      moves: [
        {
          from: "booked",
          to: "cancelled",
          by: ["staff", "customer"],
          final: true,
          window: { until: { at: "lateAnchor", minutesBefore: 1440 } },
        },
        { from: "booked", to: "late", by: ["staff", "customer"], final: true },
        {
          from: "booked",
          to: "moved",
          by: ["staff", "customer"],
          final: true,
          window: { until: "startsAt" },
          bindsStaff: true,
          customerWindow: { until: { at: "lateAnchor", minutesBefore: 1440 } },
        },
      ],
    },
    staffed: {
      who: { field: "coach", account: "user" },
      starts: "startsAt",
      ends: "endsAt",
      kind: "service",
      live: ["booked"],
      account: "required",
      open: {
        length: {
          field: "service.minutes",
          choice: { by: "length", field: "minutes", of: "service" },
        },
        client: "person",
        customer: true,
      },
    },
    allowance: {
      spends: {
        person: "person",
        holder: "holder",
        spendIn: ["booked"],
        returnIn: ["cancelled", "moved"],
        at: "startsAt",
        movedFrom: {
          field: "movedFrom",
          state: "moved",
          fixed: ["startsAt", "endsAt", "service", "length"],
          anchor: { field: "lateAnchor", from: "startsAt" },
        },
        units: { field: "units", from: ["length.uses", "service.uses"] },
        owed: { field: "owes", when: "service.owable" },
      },
    },
  },
} as unknown as Objects;

const fixture = manifest(ext, { objects });

const NOW = "2031-05-20T00:00:00.000Z";
const at = (hour: number) => new Date(Date.parse("2031-06-01T14:00:00.000Z") + hour * 3_600_000);
const iso = (hour: number) => at(hour).toISOString();
const MON = iso(0);

let admin: ActingUser;
let extUser: ActingUser;
let me: CustomerPrincipal;
let coach: { id: string; user: ActingUser };
let service: string;
let long: string;

const staff = (now = NOW) => context(admin, { clock: () => new Date(now) });
/** The pack's own tool run for a customer: what it may set beside their fields is its manifest's. */
const mine = (now = NOW, who = me) =>
  outside(who, { tool: { extension: ext, tool: "book" }, clock: () => new Date(now) });
const { invokeByName } = createInvoker(coreRegistry);
async function outcome(name: string, input: unknown, ctx: Parameters<typeof invokeByName>[2]) {
  try {
    return { ok: true, value: await invokeByName(name, input, ctx) };
  } catch (error) {
    return { ok: false, error: (error as { toJSON(): Record<string, unknown> }).toJSON() };
  }
}
const tool = (caller: ActingUser = admin) =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(NOW),
    extension: {
      id: ext,
      permissions: { operations: ["staffing.free", "staffing.hours.set"], objects: {} } as never,
      tool: {
        name: "freeTimes",
        humanOnly: true,
        permission: "records:read",
        calledBy: { account: caller.id, actor: "human" },
      },
    },
  });

async function create(object: string, values: Record<string, unknown>, now = NOW) {
  return ((await invoke("record.create", { object, values }, staff(now))) as { id: string }).id;
}
async function person() {
  return (await invoke("person.create", { displayName: unique("Member") }, staff())).id as string;
}
async function customer(): Promise<CustomerPrincipal> {
  return { kind: "customer", customerId: `cus_${unique("c")}`, personId: await person() };
}
async function pass(personId: string, uses = 10) {
  return create(PASS, { name: unique("Pass"), person: personId, uses });
}
async function used(holder: string): Promise<number> {
  const row = await rawSql.first<{ used: number }>(
    "SELECT used FROM core_allowance_period WHERE record_id = ?",
    holder,
  );
  return Number(row?.used ?? 0);
}
async function newService(values: Record<string, unknown> = {}) {
  const id = await create(SERVICE, { name: unique("PT"), minutes: 30, ...values });
  await rawSql.run(
    "INSERT INTO core_staff_qualification (account_id, kind_object, kind_record, set_by, set_at) VALUES (?, ?, ?, ?, ?)",
    coach.user.id,
    SERVICE,
    id,
    admin.id,
    NOW,
  );
  return id;
}
const slot = (hour: number, hours: number) => ({
  startsAt: iso(hour),
  endsAt: iso(hour + hours),
});
type Result = {
  ok: boolean;
  value?: { id: string };
  error?: { code: string; message: string; details?: Record<string, unknown> };
};
const book = (values: Record<string, unknown>, ctx = mine()) =>
  outcome(
    "my.create",
    { object: APPT, values: { service, coach: coach.id, ...values } },
    ctx,
  ) as Promise<Result>;
const idOf = (result: Result) => {
  expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
  return (result.value as { id: string }).id;
};
async function valuesOf(id: string) {
  return (await invoke("record.get", { object: APPT, id }, staff())).values as Record<
    string,
    unknown
  >;
}

beforeAll(async () => {
  expect(validateManifest(fixture).issues).toEqual([]);
  admin = await createUser("admin");
  extUser = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    JSON.stringify("Australia/Sydney"),
  );
  await reconcile(fixture, NOW);
  // Installed as a shipped pack: only its tools reach the staffing operations.
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      id: ext,
      permissions: {
        operations: ["staffing.free", "allowance.options", "my.create", "my.update"],
        objects: { [APPT]: ["read", "write"] },
      },
      tools: {
        book: {
          description: "Book",
          risk: "write",
          audiences: ["customer"],
          customerFields: { [APPT]: ["owes", "movedFrom"] },
        },
      },
    }),
    admin.id,
    NOW,
    NOW,
  );
  await declareCustomers({
    [PASS]: { field: "person", read: ["name"], write: [] },
    [APPT]: {
      field: "person",
      read: [
        "service",
        "length",
        "coach",
        "startsAt",
        "endsAt",
        "state",
        "holder",
        "units",
        "owes",
      ],
      write: ["service", "length", "coach", "startsAt", "endsAt", "state", "holder"],
    },
  });
  const user = await createUser("member");
  coach = { id: await create(COACH, { name: unique("Coach"), user: user.id }), user };
  service = await newService({ payThere: true });
  long = await create(LENGTH, { name: "An hour", service, minutes: 60, uses: 2 });
  // Open all of Monday, 06:00 to 20:00 there.
  await invoke(
    "staffing.hours.set",
    {
      zone: "Australia/Sydney",
      kind: "weekly",
      weekdays: ["mon"],
      startTime: "06:00",
      endTime: "20:00",
      fromDate: "2031-06-01",
    } as never,
    tool(user),
  );
  me = await customer();
}, 60_000);

describe("the declaration", () => {
  const issues = (change: (copy: typeof fixture) => void) => {
    const copy = structuredClone(fixture);
    change(copy);
    return validateManifest(copy).issues.map((i) => i.message ?? String(i));
  };
  // biome-ignore lint/suspicious/noExplicitAny: a test breaks the declaration on purpose.
  const appt = (copy: typeof fixture) => copy.objects.appointment as any;

  it("names a choice that is no relation, and lengths of another object", () => {
    expect(
      issues((c) => {
        appt(c).staffed.open.length.choice.by = "title";
      }).join("\n"),
    ).toContain('"title" must be a relation field (one record)');
    expect(
      issues((c) => {
        appt(c).staffed.open.length.choice.of = "minutes";
      }).join("\n"),
    ).toContain('"minutes" must be a relation field (one record)');
  });

  it("lets a client write the time only where the host holds them to a free one, once", () => {
    const customer = (createOnly: string[]) => (copy: typeof fixture) => {
      appt(copy).customer = {
        field: "person",
        read: ["service", "coach", "startsAt", "endsAt", "state"],
        write: ["service", "coach", "startsAt", "endsAt", "state"],
        createOnly,
      };
    };
    expect(issues(customer(["startsAt", "endsAt"]))).toEqual([]);
    expect(issues(customer(["endsAt"])).join("\n")).toContain("the time a use is counted at");
    expect(
      issues((c) => {
        customer(["startsAt"])(c);
        appt(c).staffed.open.customer = undefined;
      }).join("\n"),
    ).toContain("the time a use is counted at");
  });

  it("refuses units a caller could write, and a record that says itself it may be owed", () => {
    expect(
      issues((c) => {
        appt(c).fields.units.readOnly = false;
      }).length,
    ).toBeGreaterThan(0);
    expect(
      issues((c) => {
        appt(c).allowance.spends.owed.when = "owes";
      }).join("\n"),
    ).toContain("must be one relation away");
  });
});

describe("a length chosen", () => {
  it("free times last as long as the length; another service's length is not found", async () => {
    const free = async (input: Record<string, unknown>) =>
      (await invoke(
        "staffing.free",
        { object: APPT, kind: service, from: MON, to: iso(24), ...input } as never,
        tool(),
      )) as { times: { startsAt: string; endsAt: string }[] };
    const short = await free({});
    const hour = await free({ length: long });
    expect(short.times.at(-1)).toMatchObject(slot(19.5, 0.5));
    expect(hour.times.at(-1)).toMatchObject(slot(19, 1));
    // Told before they book until when a cancel is free, in the organisation's own days.
    const told = await free({ from: iso(8), to: iso(8.25), until: "cancel" });
    expect(told).toMatchObject({
      zone: "Australia/Sydney",
      times: [{ startsAt: iso(8), until: iso(8 - 24) }],
    });
    const other = await newService();
    await expect(free({ kind: other, length: long })).rejects.toThrow(/^No .*length with id/);
  });

  it("a customer's session is as long as the length they chose, and no other", async () => {
    await pass(me.personId);
    expect(await book({ length: long, ...slot(6, 0.5) })).toMatchObject({
      ok: false,
      error: { details: { rule: "not_free_time" } },
    });
    expect(await book(slot(6, 1))).toMatchObject({
      ok: false,
      error: { details: { rule: "not_free_time" } },
    });
    idOf(await book({ length: long, ...slot(6, 1) }));
  });

  it("no writer names another service's length, staff included", async () => {
    const other = await newService();
    const who = await person();
    await pass(who);
    const values = { service: other, length: long, coach: coach.id, person: who };
    await expect(create(APPT, { ...values, ...slot(7, 1) })).rejects.toThrow(
      /^No .*length with id/,
    );
    expect(await book({ ...values, person: undefined, ...slot(7, 1) })).toMatchObject({
      ok: false,
    });
  });
});

describe("sessions that use more than one", () => {
  it("takes 2 of a pass, gives 2 back in time, and keeps both when late", async () => {
    const who = await customer();
    const holder = await pass(who.personId);
    const first = idOf(await book({ length: long, ...slot(8, 1) }, mine(NOW, who)));
    expect(await used(holder)).toBe(2);
    expect(await valuesOf(first)).toMatchObject({ units: 2, holder });
    // What a length uses changing later changes nothing already booked.
    await invoke("record.update", { object: LENGTH, id: long, values: { uses: 5 } }, staff());
    expect(
      await outcome(
        "my.update",
        { object: APPT, id: first, values: { state: "cancelled" } },
        mine(NOW, who),
      ),
    ).toMatchObject({ ok: true });
    expect(await used(holder)).toBe(0);
    await invoke("record.update", { object: LENGTH, id: long, values: { uses: 2 } }, staff());
    const second = idOf(await book({ length: long, ...slot(8, 1) }, mine(NOW, who)));
    await invoke("record.update", { object: APPT, id: second, values: { state: "late" } }, staff());
    expect(await used(holder)).toBe(2);
  });

  it("a pass with one left cannot pay for a session of two; the short one it can", async () => {
    const who = await customer();
    const holder = await pass(who.personId, 1);
    expect(await book({ length: long, ...slot(9, 1) }, mine(NOW, who))).toMatchObject({
      ok: false,
      error: { details: { rule: "allowance", reason: "no_uses_left" } },
    });
    idOf(await book(slot(9, 0.5), mine(NOW, who)));
    expect(await used(holder)).toBe(1);
  });

  it("the database holds the limit when two of them land at once", async () => {
    const who = await customer();
    const holder = await pass(who.personId, 3);
    const both = await Promise.all([
      book({ length: long, ...slot(10, 1) }, mine(NOW, who)),
      book({ length: long, ...slot(11, 1) }, mine(NOW, who)),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await used(holder)).toBe(2);
  });
});

describe("what can pay for one", () => {
  it("the one the host would spend first, what it leaves, and why another cannot", async () => {
    const who = await customer();
    const one = await pass(who.personId, 1);
    const ten = await pass(who.personId, 10);
    const ask = (values: Record<string, unknown>, personId?: string) =>
      outcome(
        "allowance.options",
        { object: APPT, values: { service, ...values }, ...(personId ? { personId } : {}) },
        mine(NOW, who),
      );
    expect(await ask({ length: long, ...slot(9, 1) })).toMatchObject({
      ok: true,
      value: {
        uses: 2,
        items: [
          { id: ten, reason: null, left: 10 },
          { id: one, reason: "no_uses_left", left: 1 },
        ],
      },
    });
    // Nobody else's, whoever asks from outside.
    expect(await ask(slot(9, 0.5), me.personId)).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });
});

describe("paid when they come", () => {
  it("only where the service allows it; it spends nothing", async () => {
    const who = await customer();
    const holder = await pass(who.personId);
    const id = idOf(await book({ owes: true, ...slot(12, 0.5) }, mine(NOW, who)));
    expect(await used(holder)).toBe(0);
    expect(await valuesOf(id)).toMatchObject({ owes: true });
    const closed = await newService({ payThere: false });
    expect(
      await book({ service: closed, owes: true, ...slot(12.5, 0.5) }, mine(NOW, who)),
    ).toMatchObject({ ok: false, error: { details: { reason: "not_owed" } } });
    // Nor turned on or off once it is booked.
    expect(
      await outcome("my.update", { object: APPT, id, values: { owes: false } }, mine(NOW, who)),
    ).toMatchObject({ ok: false });
  });
});

describe("a customer moves their own", () => {
  it("in its window, the session and its late point going with it", async () => {
    const who = await customer();
    const holder = await pass(who.personId);
    const from = idOf(await book({ length: long, ...slot(13, 1) }, mine(NOW, who)));
    const to = idOf(await book({ length: long, movedFrom: from, ...slot(14, 1) }, mine(NOW, who)));
    expect(await valuesOf(from)).toMatchObject({ state: "moved" });
    expect(await valuesOf(to)).toMatchObject({ state: "booked", units: 2, lateAnchor: iso(13) });
    expect(await used(holder)).toBe(2);
    // Within a day of the first start it is too late, and the booking stands.
    expect(
      await book({ length: long, movedFrom: to, ...slot(15, 1) }, mine(iso(-1), who)),
    ).toMatchObject({ ok: false });
    expect(await valuesOf(to)).toMatchObject({ state: "booked" });
    expect(await used(holder)).toBe(2);
  });

  it("nobody else's: answered as one that is not there", async () => {
    const theirs = await customer();
    await pass(theirs.personId);
    const from = idOf(await book(slot(16, 0.5), mine(NOW, theirs)));
    const who = await customer();
    await pass(who.personId);
    const refused = await book({ movedFrom: from, ...slot(17, 0.5) }, mine(NOW, who));
    expect(refused).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await valuesOf(from)).toMatchObject({ state: "booked" });
  });

  // The Monday after, which nothing above has filled.
  const week = 7 * 24;
  it("as long, and using as many, as when it was booked, though the length has changed", async () => {
    const change = (values: Record<string, unknown>) =>
      invoke("record.update", { object: LENGTH, id: long, values }, staff());
    const who = await customer();
    const holder = await pass(who.personId);
    const from = idOf(await book({ length: long, ...slot(week + 8, 1) }, mine(NOW, who)));
    await change({ minutes: 75, uses: 3 });
    try {
      // Free times for the move are as long as it was booked for; a new one's as long as now.
      const lasting = async (more: Record<string, unknown>) => {
        const { times } = await invoke(
          "staffing.free",
          {
            object: APPT,
            kind: service,
            from: iso(week + 9),
            to: iso(week + 9.5),
            ...more,
          } as never,
          mine(NOW, who) as never,
        );
        return times.map((t) => (Date.parse(t.endsAt) - Date.parse(t.startsAt)) / 60_000);
      };
      expect(await lasting({ moving: from })).toEqual([60]);
      expect(await lasting({ length: long })).toEqual([75]);
      const stranger = await customer();
      expect(
        await outcome(
          "staffing.free",
          { object: APPT, kind: service, moving: from, from: iso(week + 9), to: iso(week + 10) },
          mine(NOW, stranger),
        ),
      ).toMatchObject({ ok: false, error: { code: "not_found" } });

      const wrong = await book(
        { length: long, movedFrom: from, ...slot(week + 9, 1.25) },
        mine(NOW, who),
      );
      expect(wrong).toMatchObject({ ok: false, error: { details: { rule: "not_free_time" } } });
      const to = idOf(
        await book({ length: long, movedFrom: from, ...slot(week + 9, 1) }, mine(NOW, who)),
      );
      expect(await valuesOf(to)).toMatchObject({ units: 2 });
      expect(await used(holder)).toBe(2);
      // Another length is another booking: judged by what that one is now.
      const other = await book({ movedFrom: to, ...slot(week + 10, 1) }, mine(NOW, who));
      expect(other).toMatchObject({ ok: false, error: { details: { rule: "not_free_time" } } });
    } finally {
      await change({ minutes: 60, uses: 2 });
    }
  });

  it("though its length was taken away", async () => {
    const gone = await create(LENGTH, { name: "90", service, minutes: 90, uses: 3 });
    const who = await customer();
    const holder = await pass(who.personId);
    const from = idOf(await book({ length: gone, ...slot(week + 12, 1.5) }, mine(NOW, who)));
    await invoke("record.delete", { object: LENGTH, id: gone }, staff());
    const to = idOf(await book({ movedFrom: from, ...slot(week + 14, 1.5) }, mine(NOW, who)));
    expect(await valuesOf(to)).toMatchObject({ units: 3 });
    expect(await used(holder)).toBe(3);
  });

  it("one that is owed stays owed", async () => {
    const who = await customer();
    const from = idOf(await book({ owes: true, ...slot(18, 0.5) }, mine(NOW, who)));
    const to = idOf(await book({ movedFrom: from, ...slot(18.5, 0.5) }, mine(NOW, who)));
    expect(await valuesOf(to)).toMatchObject({ owes: true });
  });
});
