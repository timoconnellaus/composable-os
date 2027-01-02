// Stage 104 piece S3 (ADR 1471): the blanks a pack declares for a message, filled by the host in
// a staff member's text. Against real Postgres, with a stand-in for the integration host that
// records what it was handed. No text is sent.
//   - a pack declares a blank and the record that fills it; `text.blanks` offers it for a record,
//     with what would go in;
//   - a sent text has it filled, in what is handed over and in the person's history;
//   - a blank with nothing to fill it refuses the text before anything is sent: an empty field, a
//     value that holds a link, and a blank written with no record to fill it;
//   - a text about one person's record never goes to another, except a party in a role the
//     declaration names;
//   - a text with no blank goes exactly as it did;
//   - a follow-up's words are filled from the record that brought its card there, or not sent;
//   - a runtime extension cannot declare blanks; a viewer and an AI caller are offered none.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  checkManifest,
  fillFollowUps,
  fillTextBlanks,
  type IntegrationRuntime,
  invoke,
  invokeByName,
  runFollowUpsDue,
} from "../src/index.ts";
import { orgReader } from "../src/visibility/index.ts";
import { db as database, meterDatabase, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;

const handed: { method: string; args: unknown[]; purpose: string }[] = [];
const integrations = {
  callAsHost: async (input: { method: string; args: unknown[]; purpose: string }) => {
    handed.push({ method: input.method, args: input.args, purpose: input.purpose });
    return { value: { status: "sent", segments: 1 }, pending: [], applied: [], failed: [] };
  },
} as unknown as IntegrationRuntime;

/** A zone where it is about midday now, so the real clock is outside quiet hours. */
const middayZone = () => {
  const offset = 12 - new Date().getUTCHours();
  const hours = offset > 12 ? offset - 24 : offset < -11 ? offset + 24 : offset;
  return hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
};
const ext = extId("blk");

const pack = () =>
  manifest(ext, {
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        parties: {
          roles: [
            { value: "tenant", label: "Tenant" },
            { value: "agent", label: "Agent" },
          ],
        },
        fields: {
          title: { type: "text", label: "Title" },
          startsAt: { type: "datetime", label: "Starts" },
          zone: { type: "text", label: "Time zone" },
          arrival: { type: "text", label: "Arrival window" },
          person: { type: "relation", label: "Person", to: "person" },
          state: {
            type: "select",
            label: "State",
            default: "open",
            options: [
              { value: "open", label: "Open" },
              { value: "off", label: "Called off" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "open",
          moves: [{ from: "open", to: "off", by: ["staff"] }],
        },
      },
      note: {
        label: "Note",
        plural: "Notes",
        titleField: "title",
        fields: { title: { type: "text", label: "Title" } },
      },
    },
    messageBlanks: {
      visit: {
        label: "The visit",
        person: "person",
        parties: ["tenant"],
        over: ["off"],
        blanks: {
          what: { label: "What needs fixing", field: "title", max: 80 },
          day: { label: "Day of the visit", field: "startsAt", format: "date", zone: "zone" },
          arrival: { label: "Arrival window", field: "arrival" },
        },
      },
    },
  });

let next = 0;
const mobile = () => `+614${String(30_000_000 + next++).padStart(8, "0")}`;

async function person(givenName = "Amy") {
  return (await invoke(
    "person.create",
    { displayName: `${givenName} ${unique("B")}`, givenName, phones: [{ number: mobile() }] },
    context(member),
  )) as { id: string };
}

async function visit(personId: string | null, values: Record<string, unknown> = {}) {
  return (await invoke(
    "record.create",
    {
      object: `${ext}.visit`,
      values: {
        title: "Toilet cistern runs",
        startsAt: "2026-12-09T21:00:00.000Z",
        zone: "Australia/Sydney",
        arrival: "between 8 and 10 am",
        ...(personId ? { person: personId } : {}),
        ...values,
      },
    },
    context(member),
  )) as { id: string };
}

const about = (id: string) => ({ object: `${ext}.visit`, id });

const send = (personId: string, words: string, record?: { object: string; id: string }) =>
  invokeByName(
    "text.send",
    { personId, words, ...(record ? { about: record } : {}) },
    context(member, { integrations }),
  );

type Blank = {
  key: string;
  name: string;
  group: string;
  value: string | null;
  problem: string | null;
};
const blanks = async (personId: string, record: { object: string; id: string }, user = member) =>
  (
    (await invokeByName("text.blanks", { personId, about: record }, context(user))) as {
      items: Blank[];
    }
  ).items;

const bodies = (personId: string) =>
  rawSql.all<{ body: string }>(
    "SELECT body FROM core_text_message WHERE person_id = ? ORDER BY occurred_at, seq",
    personId,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  await invokeByName(
    "routineMail.settings.update",
    {
      textCountries: ["AU"],
      textSegmentPriceMinor: 8,
      textLimitMinor: 100_000,
      quietZone: middayZone(),
      senderName: "Example Plumbing",
    },
    context(admin),
  );
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'text', 'org', ?, 'Texts', 'active', ?, ?, ?) ON CONFLICT (id) DO NOTHING",
    "con_text_blanks",
    admin.id,
    JSON.stringify([{ key: "text://sender", pattern: "text://sender" }]),
    now,
    now,
  );
  await reconcile(pack());
  // The test's pack stands for a shipped one: only a shipped pack's blanks are read.
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(pack()),
    admin.id,
    now,
    now,
  );
});

beforeEach(() => {
  handed.length = 0;
});

describe("who may declare blanks", () => {
  it("a shipped pack may; a runtime extension is refused", async () => {
    const id = extId("blr");
    const now = new Date().toISOString();
    const runtime = await checkManifest(database.query, id, { ...pack(), id }, now, {
      source: "runtime",
    });
    expect(runtime.plan).toBeNull();
    expect(runtime.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "outside_audience", path: "messageBlanks.visit" }),
      ]),
    );
    const shipped = await checkManifest(database.query, id, { ...pack(), id }, now, {
      source: "shipped",
    });
    expect(shipped.issues).toEqual([]);
  });
});

describe("what the writer is offered", () => {
  it("the record's blanks, each with what would go in", async () => {
    const amy = await person();
    const record = await visit(amy.id);
    expect(await blanks(amy.id, about(record.id))).toEqual([
      {
        key: "what needs fixing",
        name: `${ext}.visit.what`,
        group: "The visit",
        value: "Toilet cistern runs",
        problem: null,
      },
      {
        key: "day of the visit",
        name: `${ext}.visit.day`,
        group: "The visit",
        value: "Thursday 10 December",
        problem: null,
      },
      {
        key: "arrival window",
        name: `${ext}.visit.arrival`,
        group: "The visit",
        value: "between 8 and 10 am",
        problem: null,
      },
    ]);
  });

  it("an empty blank is named with why; an object that declares none has none", async () => {
    const amy = await person();
    const record = await visit(amy.id, { arrival: "" });
    const offered = await blanks(amy.id, about(record.id));
    expect(offered.find((b) => b.key === "arrival window")).toMatchObject({
      value: null,
      problem: "it is empty",
    });
    const note = (await invoke(
      "record.create",
      { object: `${ext}.note`, values: { title: "A note" } },
      context(member),
    )) as { id: string };
    expect(await blanks(amy.id, { object: `${ext}.note`, id: note.id })).toEqual([]);
  });

  it("a viewer and an AI caller are offered none; a record that is not there is not found", async () => {
    const amy = await person();
    const record = await visit(amy.id);
    await expect(blanks(amy.id, about(record.id), viewer)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      invokeByName(
        "text.blanks",
        { personId: amy.id, about: about(record.id) },
        context(member, { actor: "assistant", origin: { surface: "assistant" } }),
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(blanks(amy.id, about("nope"))).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("a sent text", () => {
  it("has each blank filled, with the host's own details, in what is handed over and the history", async () => {
    const amy = await person();
    const record = await visit(amy.id);
    await send(
      amy.id,
      "Hi {first name}, about {what needs fixing}: can we come {day of the visit} {arrival window}?",
      about(record.id),
    );
    const text =
      "Hi Amy, about Toilet cistern runs: can we come Thursday 10 December between 8 and 10 am?";
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({ method: "sendPerson", purpose: "person-text" });
    expect((handed[0]?.args[0] as { text: string } | undefined)?.text).toBe(text);
    expect(await bodies(amy.id)).toEqual([{ body: text }]);
  });

  it("with no blank goes exactly as it did: a detail is filled and any other {word} is left", async () => {
    const amy = await person();
    await send(amy.id, "Hi {first name}, see {the fridge}");
    expect((handed[0]?.args[0] as { text: string } | undefined)?.text).toBe(
      "Hi Amy, see {the fridge}",
    );
  });
});

describe("a blank with nothing to fill it", () => {
  const refused = async (run: Promise<unknown>) => {
    const error = await refusal(run);
    expect(handed).toEqual([]);
    return error;
  };

  it("an empty field refuses the text before it is sent", async () => {
    const amy = await person();
    const record = await visit(amy.id, { arrival: "" });
    const error = await refused(send(amy.id, "We will come {arrival window}", about(record.id)));
    expect(error).toMatchObject({
      code: "conflict",
      details: {
        refusal: {
          code: "missing_detail",
          detail: "nothing to put in {arrival window}: it is empty",
        },
      },
    });
    expect(await bodies(amy.id)).toEqual([]);
  });

  it("a value that holds a link is not put in, and the text is refused", async () => {
    const amy = await person();
    const record = await visit(amy.id, { title: "see www.example.com" });
    const error = await refused(send(amy.id, "About {what needs fixing}", about(record.id)));
    expect(error).toMatchObject({
      details: {
        refusal: {
          code: "missing_detail",
          detail: "nothing to put in {what needs fixing}: it holds a link, an address or markup",
        },
      },
    });
  });

  it("a blank written with no record to fill it is refused", async () => {
    const amy = await person();
    const error = await refused(send(amy.id, "We will come {day of the visit}"));
    expect(error).toMatchObject({
      details: {
        refusal: {
          code: "missing_detail",
          detail: "nothing to put in {day of the visit}: this text has nothing to take it from",
        },
      },
    });
  });
});

describe("whose record it is", () => {
  it("a text about one person's record never goes to another", async () => {
    const amy = await person();
    const other = await person("Ben");
    const record = await visit(amy.id);
    await expect(
      send(other.id, "About {what needs fixing}", about(record.id)),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(blanks(other.id, about(record.id))).rejects.toMatchObject({ code: "conflict" });
    expect(handed).toEqual([]);
  });

  it("a party in a role the declaration names may be sent it; one in another role may not", async () => {
    const owner = await person();
    const tenant = await person("Tess");
    const agent = await person("Ari");
    const record = await visit(owner.id);
    for (const [who, role] of [
      [tenant, "tenant"],
      [agent, "agent"],
    ] as const) {
      await invoke(
        "party.add",
        { object: `${ext}.visit`, recordId: record.id, personId: who.id, role },
        context(member),
      );
    }
    await send(tenant.id, "Hi {first name}, we come {day of the visit}", about(record.id));
    expect((handed[0]?.args[0] as { text: string } | undefined)?.text).toBe(
      "Hi Tess, we come Thursday 10 December",
    );
    await expect(
      send(agent.id, "We come {day of the visit}", about(record.id)),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(handed).toHaveLength(1);
  });
});

describe("filling", () => {
  it("puts a value in every place its blank is written, and names a missing one once", () => {
    const filled = fillTextBlanks(
      "{day} and {day}, {gone} and {gone}, {other}",
      [
        { key: "day", name: "p.o.day", group: "G", value: "Monday", problem: null },
        { key: "gone", name: "p.o.gone", group: "G", value: null, problem: "it is empty" },
      ],
      new Set(["other"]),
    );
    expect(filled.words).toBe("Monday and Monday, {gone} and {gone}, {other}");
    expect(filled.missing).toEqual([
      { key: "gone", why: "it is empty" },
      { key: "other", why: "this text has nothing to take it from" },
    ]);
  });
});

describe("a follow-up sent for a record (stage 104 step 18)", () => {
  /** A step's one follow-up, reached for `personId` because of `record`. */
  async function reached(
    personId: string,
    item: { kind: "text" | "task"; words: string },
    record: { object: string; id: string } | null,
  ) {
    const key = `pipelines.step:${unique("s")}`;
    const group = `pipelines.card:${unique("c")}:1`;
    await invoke(
      "followUp.plan.save",
      { key, items: [{ id: "f1", after: 0, ...item }], stopOnReply: true, marketing: false },
      context(admin),
    );
    await invoke(
      "followUp.start",
      { plan: key, group, personId, label: "Due", about: "Board", ownerId: null, subject: record },
      context(admin, {
        actor: "extension",
        origin: { surface: "extension", extensionId: "pipelines" },
        extension: {
          id: "pipelines",
          permissions: {
            read: ["person"],
            write: [],
            operations: ["followUp.start"],
            modules: ["ops"],
          },
        },
      }),
    );
    await runFollowUpsDue(
      { db: database, integrations },
      new Date(Date.now() + 60_000).toISOString(),
    );
    const [row] = await rawSql.all<{
      status: string;
      reason: string | null;
      detail: string | null;
      task_id: string | null;
    }>("SELECT status, reason, detail, task_id FROM core_follow_up WHERE group_key = ?", group);
    return row;
  }
  const words = "Hi {first name}, about {what needs fixing}.";

  beforeAll(() => invoke("followUp.settings.update", { sendOnOwn: true }, context(admin)));

  it("fills the text from the record that brought the card there", async () => {
    const amy = await person();
    const { id } = await visit(amy.id);
    expect(await reached(amy.id, { kind: "text", words }, about(id))).toMatchObject({
      status: "sent",
    });
    expect((await bodies(amy.id))[0]?.body).toContain("Hi Amy, about Toilet cistern runs.");
  });

  it("does not send with nothing to put in, and says what was missing", async () => {
    const amy = await person();
    const empty = await visit(amy.id, { arrival: null });
    const others = await visit((await person("Bea")).id);
    handed.length = 0;
    for (const [text, record] of [
      ["See you {arrival window}.", about(empty.id)],
      // Moved there by hand: no record brought the card.
      [words, null],
      // Another person's record never fills this one's text.
      [words, about(others.id)],
      [words, about("rec_gone")],
    ] as const) {
      const row = await reached(amy.id, { kind: "text", words: text }, record);
      expect(row).toMatchObject({ status: "not_sent", reason: "missing_detail" });
      expect(row?.detail).toMatch(
        /^(nothing to put in \{(arrival window|what needs fixing)\}: |Visit deleted$)/,
      );
    }
    expect(handed).toHaveLength(0);
    expect(await bodies(amy.id)).toEqual([]);
  });

  it("sends nothing about a record that is over or deleted, and makes no task, though the words hold no blank", async () => {
    const amy = await person();
    const off = await visit(amy.id);
    await invoke(
      "record.update",
      { object: `${ext}.visit`, id: off.id, values: { state: "off" } },
      context(member),
    );
    const deleted = await visit(amy.id);
    await invoke("record.delete", { object: `${ext}.visit`, id: deleted.id }, context(member));
    handed.length = 0;
    for (const [id, detail] of [
      [off.id, "Visit marked Called off"],
      [deleted.id, "Visit deleted"],
    ] as const) {
      expect(
        await reached(amy.id, { kind: "text", words: "See you soon." }, about(id)),
      ).toMatchObject({ status: "not_sent", reason: "missing_detail", detail });
      expect(
        await reached(amy.id, { kind: "task", words: "Ring {first name}" }, about(id)),
      ).toMatchObject({ status: "not_sent", reason: "missing_detail", detail, task_id: null });
    }
    expect(handed).toHaveLength(0);
    const open = await visit(amy.id);
    expect(
      await reached(amy.id, { kind: "text", words: "See you soon." }, about(open.id)),
    ).toMatchObject({ status: "sent" });
  });

  it("fills a task's words where it can, and makes the task all the same where it cannot", async () => {
    const amy = await person();
    const { id } = await visit(amy.id);
    const titles = [];
    for (const record of [about(id), null]) {
      const row = await reached(
        amy.id,
        { kind: "task", words: "Ring {first name}: {what needs fixing}" },
        record,
      );
      const task = await rawSql.all<{ title: string }>(
        "SELECT title FROM core_task WHERE id = ?",
        row?.task_id ?? "",
      );
      titles.push(task[0]?.title);
    }
    expect(titles).toEqual([
      "Ring Amy: Toilet cistern runs",
      "Ring Amy: [missing: what needs fixing]",
    ]);
  });

  /** A step's one follow-up, lined up for two days' time and not run. */
  async function linedUp(
    personId: string,
    item: { kind: "text" | "task"; words: string },
    record: { object: string; id: string } | null,
    group = `pipelines.card:${unique("c")}:1`,
  ) {
    const key = `pipelines.step:${unique("s")}`;
    await invoke(
      "followUp.plan.save",
      { key, items: [{ id: "f1", after: 2880, ...item }], stopOnReply: true, marketing: false },
      context(admin),
    );
    await rawSql.run(
      `INSERT INTO core_follow_up (id, plan_key, item_id, group_key, person_id, kind, words,
         subject_object, subject_id, due_at, status, created_at, updated_at)
       VALUES (?, ?, 'f1', ?, ?, ?, ?, ?, ?, ?, 'due', ?, ?)`,
      `fup_${unique("f")}`,
      key,
      group,
      personId,
      item.kind,
      item.words,
      record?.object ?? null,
      record?.id ?? null,
      ...Array(3).fill("2040-01-01T00:00:00.000Z"),
    );
    return group;
  }
  const listed = async (group: string) =>
    (await invoke("followUp.list", { tab: "coming", group }, context(member))).items[0]?.words;

  it("is listed with the record's details in it, or what is missing by name", async () => {
    const amy = await person();
    const { id } = await visit(amy.id, { arrival: null });
    const others = await visit((await person("Bea")).id, { title: "Bea's own business" });
    const all = "{first name}: {what needs fixing}, {arrival window}";
    for (const kind of ["text", "task"] as const) {
      expect(await listed(await linedUp(amy.id, { kind, words: all }, about(id)))).toBe(
        "Amy: Toilet cistern runs, [missing: arrival window]",
      );
      // No record, and another person's: nothing of it is shown.
      for (const record of [null, about(others.id)]) {
        expect(await listed(await linedUp(amy.id, { kind, words: all }, record))).toBe(
          "Amy: [missing: what needs fixing], [missing: arrival window]",
        );
      }
    }
  });

  it("reads many people's records together, not one a row", async () => {
    const texts: Parameters<typeof fillFollowUps>[1][number][] = [];
    for (const name of ["Amy", "Bea", "Cal", "Dee", "Eli", "Flo"]) {
      const { id } = await person(name);
      const own = await visit(id, { title: `Job for ${name}` });
      texts.push({ personId: id, words, ownerId: member.id, subject: about(own.id) });
    }
    const reader = orgReader(database.query);
    const count = async (given: typeof texts) => {
      const meter = meterDatabase();
      const filled = await fillFollowUps({ ...reader, db: meter.db.query }, given);
      return { statements: meter.statements, last: filled.at(-1)?.text };
    };
    const one = await count(texts.slice(0, 1));
    expect(await count(texts)).toEqual({
      statements: one.statements,
      last: "Hi Flo, about Job for Flo.",
    });
  });
});
