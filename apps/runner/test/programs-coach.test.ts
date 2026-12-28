// Programs' coach role (ADR 0889) in the real host and sandbox: a staff account given
// `programs.staffmember` reaches its own clients' training only, the People an active assignment names
// it coach of. It lists and opens their sessions, reads them with the tools, logs and marks for
// them, and reads their history and progress; it reaches nobody else's sessions, sets or
// assignments (not by a list, a get, a tool, or a nested call of a tool), no class session, and
// no other operation in the registry. The reach ends with the assignment and follows its coach.
// The role's client (roles.json) backs the coach's client view and session screen, and nothing
// a coach must not call.
import {
  type ActingUser,
  type AnyOperation,
  type CustomerPrincipal,
  checkManifest,
  coreRegistry,
  type LooksAfterLimit,
  loadExtensionOperations,
  loadStaffRights,
  looksAfterWhere,
  newId,
  photoLinks,
  recordSentText,
  roleLooksAfterFor,
} from "@composable-os/core";
import { toManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import roles from "../../../packages/core/api/v1/roles.json";
import programsPack from "../../../packs/programs/index.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db } from "./helpers.ts";
import {
  ASSIGNMENT,
  CLASSTYPE,
  classFromBefore,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  LOG,
  PROGRAM,
  refusal,
  run,
  SESSION,
  staff,
  twoWeeks,
} from "./programs-fixture.ts";

const START = "2026-12-07"; // a Monday
let admin: ActingUser;
let kim: ActingUser; // the coach-role account
let plain: ActingUser; // a member of staff with no pack role
let ada: CustomerPrincipal; // Kim's client
let ben: CustomerPrincipal; // not Kim's
let bank: { pike: string; row: string };
let clientProgram: string;
let classProgram: string;
let classType: string;
let adaAssignment: string;
let benAssignment: string;
let classAssignment: string;

interface Page {
  items: { id: string; values: Record<string, unknown> }[];
  nextCursor: string | null;
}

async function staffAccount(name: string, role: "member" | "viewer" = "member") {
  const id = newId("user");
  const email = `${id}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
    id,
    name,
    email,
    now,
    now,
    role,
  );
  return { id, email, name, role } as ActingUser;
}

const sessionsOf = async (assignment: string) =>
  (
    await run<Page>(
      "record.list",
      { object: SESSION, filter: { field: "assignment", op: "eq", value: assignment } },
      staff(admin),
    )
  ).items;

async function assign(input: Record<string, unknown>) {
  return (
    await run<{ assignmentId: string }>(
      "x.programs.assign",
      { startDate: START, ...input },
      staff(admin),
    )
  ).assignmentId;
}

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  kim = await staffAccount("Coach Kim");
  await run("user.setPackRole", { id: kim.id, role: "programs.staffmember" }, staff(admin));
  kim = { ...kim, role: "viewer" };
  plain = await staffAccount("Plain member");
  ada = await createCustomer(admin, "ada", "Ada");
  ben = await createCustomer(admin, "ben", "Ben");
  bank = {
    pike: await create(admin, EXERCISE, { name: "Pike press", measure: "reps" }),
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "weight_reps" }),
  };
  clientProgram = await create(admin, PROGRAM, {
    title: "Coached",
    kind: "client",
    layout: twoWeeks(bank),
  });
  await run("record.publish", { object: PROGRAM, id: clientProgram }, staff(admin));
  // Dated by weekday and with kilograms: published before the host refused them (ADR 1340).
  classProgram = await classFromBefore(admin, { title: "Class", layout: twoWeeks(bank) });
  classType = await create(admin, CLASSTYPE, { name: "Handstands", order: 1 });
  adaAssignment = await assign({ programId: clientProgram, personId: ada.personId });
  benAssignment = await assign({ programId: clientProgram, personId: ben.personId });
  // A class's assignment naming Kim gives no one: it is about no Person.
  classAssignment = await assign({ programId: classProgram, classTypeId: classType });
  // A person names the coach on the assignment's page.
  for (const id of [adaAssignment, classAssignment]) await setCoach(id, kim.id);
}, 180_000);

/** A person (an admin, in the admin) names the assignment's coach. */
const setCoach = (id: string, coach: string | null) =>
  run("record.update", { object: ASSIGNMENT, id, values: { coach } }, staff(admin));

describe("the coach role (ADR 0889)", () => {
  it("lists and opens its clients' sessions and assignments, and nobody else's", async () => {
    const ada1 = (await sessionsOf(adaAssignment)).map((s) => s.id).sort();
    const ben1 = await sessionsOf(benAssignment);
    const class1 = await sessionsOf(classAssignment);
    expect(ada1).toHaveLength(4);
    const listed = await run<Page>("record.list", { object: SESSION, limit: 100 }, staff(kim));
    expect(listed.items.map((s) => s.id).sort()).toEqual(ada1);
    // Naming someone else finds nothing; a page of one has no cursor to another's.
    expect(
      (
        await run<Page>(
          "record.list",
          { object: SESSION, filter: { field: "person", op: "eq", value: ben.personId } },
          staff(kim),
        )
      ).items,
    ).toEqual([]);
    const page = await run<Page>(
      "record.list",
      {
        object: SESSION,
        filter: {
          field: "assignment",
          op: "in",
          value: [adaAssignment, benAssignment, classAssignment],
        },
        sort: { field: "date", direction: "desc" },
        limit: 4,
      },
      staff(kim),
    );
    expect(page.items.map((s) => s.id).sort()).toEqual(ada1);
    expect(page.nextCursor).toBeNull();
    // A projection without the person still holds it.
    const projected = await run<Page>(
      "record.list",
      { object: SESSION, fields: ["name"], limit: 100 },
      staff(kim),
    );
    expect(projected.items.map((s) => s.id).sort()).toEqual(ada1);
    await run("record.get", { object: SESSION, id: ada1[0] }, staff(kim));
    for (const other of [ben1[0], class1[0]]) {
      expect(
        (await refusal(run("record.get", { object: SESSION, id: other?.id }, staff(kim)))).code,
      ).toBe("not_found");
    }
    const assignments = await run<Page>("record.list", { object: ASSIGNMENT }, staff(kim));
    expect(assignments.items.map((a) => a.id)).toEqual([adaAssignment]);
    expect(
      (await refusal(run("record.get", { object: ASSIGNMENT, id: benAssignment }, staff(kim))))
        .code,
    ).toBe("not_found");
    // Other staff are not limited.
    expect(
      (await run<Page>("record.list", { object: SESSION, limit: 200 }, staff(plain))).items.length,
    ).toBeGreaterThanOrEqual(12);
  });

  it("reads, logs and marks for its client with the tools; another's is not found", async () => {
    const [mon, , monWeek2] = (await sessionsOf(adaAssignment)).sort((x, y) =>
      String(x.values.date).localeCompare(String(y.values.date)),
    );
    const [benMon] = await sessionsOf(benAssignment);
    const [classMon] = await sessionsOf(classAssignment);
    const today = await run<{ sessions: { id: string }[] }>(
      "x.programs.today",
      { date: START, personId: ada.personId },
      staff(kim),
    );
    expect(today.sessions.map((s) => s.id)).toEqual([mon?.id]);
    expect(
      (
        await run<{ sessions: unknown[] }>(
          "x.programs.today",
          { date: START, personId: ben.personId },
          staff(kim),
        )
      ).sessions,
    ).toEqual([]);
    const got = await run<{ session: { id: string } }>(
      "x.programs.sessionGet",
      { sessionId: mon?.id },
      staff(kim),
    );
    expect(got.session.id).toBe(mon?.id);
    const set = await run<{ id: string; recordedAs: string; recordedByName: string }>(
      "x.programs.logAdd",
      { sessionId: mon?.id, item: "A1", setNumber: 1, actual: { reps: 8, load: 22.5 }, rpe: 7 },
      staff(kim),
    );
    expect(set).toMatchObject({ recordedAs: "staff", recordedByName: "Coach Kim" });
    const row = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: LOG, id: set.id },
      staff(admin),
    );
    expect(row.values).toMatchObject({ person: ada.personId, recordedBy: kim.id });
    expect(
      await run<{ rpe: number }>("x.programs.logUpdate", { logId: set.id, rpe: 8 }, staff(kim)),
    ).toMatchObject({ rpe: 8 });
    expect(
      await run<{ changed: boolean }>(
        "x.programs.sessionComplete",
        { sessionId: mon?.id },
        staff(kim),
      ),
    ).toMatchObject({ changed: true });
    // The last time shows on the next week's session; history and progress are hers.
    const next = await run<{ exercises: { id: string; last: { reps: number }[] }[] }>(
      "x.programs.sessionGet",
      { sessionId: monWeek2?.id },
      staff(kim),
    );
    expect(next.exercises.find((e) => e.id === bank.row)?.last).toEqual([
      expect.objectContaining({ reps: 8 }),
    ]);
    const history = await run<{ sets: unknown[] }>(
      "x.programs.history",
      { exerciseId: bank.row, personId: ada.personId },
      staff(kim),
    );
    expect(history.sets).toHaveLength(1);
    const progress = await run<{ assignments: { id: string; done: number }[] }>(
      "x.programs.progress",
      { personId: ada.personId },
      staff(kim),
    );
    expect(progress.assignments).toEqual([expect.objectContaining({ id: adaAssignment, done: 1 })]);

    // A set ticked by mistake is taken back (to the Trash; the approval policy may hold it).
    await run(
      "x.programs.logAdd",
      { sessionId: mon?.id, item: "A1", setNumber: 2, actual: { reps: 8 } },
      staff(kim),
    );
    const taken = await run<{ removed: number; waiting: number }>(
      "x.programs.logRemove",
      { sessionId: mon?.id, item: "A1", exerciseId: bank.row, setNumber: 2 },
      staff(kim),
    );
    expect(taken.removed + taken.waiting).toBe(1);

    // Ben's: his set (logged by the desk) and his sessions are out of reach, whatever the tool.
    const bens = await run<{ id: string }>(
      "x.programs.logAdd",
      { sessionId: benMon?.id, item: "A1", setNumber: 1, actual: { reps: 6 } },
      staff(plain),
    );
    for (const [name, input] of [
      ["x.programs.sessionGet", { sessionId: benMon?.id }],
      ["x.programs.logAdd", { sessionId: benMon?.id, item: "A1", setNumber: 2, actual: {} }],
      ["x.programs.sessionComplete", { sessionId: benMon?.id }],
      ["x.programs.logUpdate", { logId: bens.id, rpe: 9 }],
      [
        "x.programs.logRemove",
        { sessionId: benMon?.id, item: "A1", exerciseId: bank.row, setNumber: 1 },
      ],
      // A class session is about no one: not Kim's, even for her own client.
      ["x.programs.sessionGet", { sessionId: classMon?.id, personId: ada.personId }],
      [
        "x.programs.logAdd",
        { sessionId: classMon?.id, item: "A1", level: 1, setNumber: 1, actual: { reps: 5 } },
      ],
    ] as const) {
      expect([name, JSON.stringify(await refusal(run(name, input, staff(kim))))]).toEqual([
        name,
        expect.stringContaining("not_found"),
      ]);
    }
    // Nothing of Ben's comes back through a person-scoped read either.
    expect(
      (
        await run<{ sets: unknown[] }>(
          "x.programs.history",
          { exerciseId: bank.row, personId: ben.personId },
          staff(kim),
        )
      ).sets,
    ).toEqual([]);
    expect(
      await run<{ exercises: unknown[]; assignments: unknown[] }>(
        "x.programs.progress",
        { personId: ben.personId },
        staff(kim),
      ),
    ).toMatchObject({ exercises: [], assignments: [] });
    // Nor where Ben stands on an exercise: no figure of his is worked out for Kim.
    expect(
      await run<{ exercises: { latest: unknown; trend: number[] }[] }>(
        "x.programs.standing",
        { personId: ben.personId, exercises: [{ exerciseId: bank.row }] },
        staff(kim),
      ),
    ).toMatchObject({ exercises: [{ exerciseId: bank.row, latest: null, trend: [] }] });
    // Her own client's she reads.
    expect(
      await run<{ person: { id: string } }>(
        "x.programs.standing",
        { personId: ada.personId, exercises: [] },
        staff(kim),
      ),
    ).toMatchObject({ person: { id: ada.personId }, exercises: [] });
    // Unchanged for anyone else.
    expect(
      (
        await run<{ sets: unknown[] }>(
          "x.programs.history",
          { exerciseId: bank.row, personId: ben.personId },
          staff(plain),
        )
      ).sets,
    ).toHaveLength(1);
  }, 60_000);

  it("is refused every other operation in the registry, whatever its input", async () => {
    const COACH_MAY = new Set(
      (roles.roles.find((r) => r.name === "programs.staffmember")?.operations ?? []) as string[],
    );
    expect([...COACH_MAY].sort()).toEqual(
      [
        // What it may do, for a screen to offer only that (ADR 1001).
        "access.mine",
        "ack.confirm",
        "ack.mine",
        // Published versions every staff account reads (ADR 0701), on a staff-read object only.
        "content.search",
        "content.staffGet",
        "content.staffList",
        "record.get",
        "record.list",
        // The records it makes or changes itself: client programs and the bank (ADR 1001).
        "record.create",
        "record.update",
        "record.publish",
        "record.restoreVersion",
        "record.versions",
        // One published version, to set the builder's changes against (stage 96 step 11).
        "record.version",
        // Assigning a program to a client it looks after (ADR 1001).
        "x.programs.assign",
        // The class queue's tools (stage 100) ask for programs:assign, which the role holds, so
        // they are on its list; each ends at what the role cannot read (programs-coach-class.test.ts).
        // Whether they should be on it at all is the owner's decision.
        "x.programs.classNext",
        "x.programs.classRefresh",
        "x.programs.classUnqueue",
        // The bank's usage counts, read as the bank is (stage 96 step 11).
        "x.programs.bankUsage",
        // Adding to the bank in bulk (stage 93 step 1, ADR 1270): a change to an exercise already
        // there is still refused by the role's writes.
        "x.programs.exercisesUpsert",
        // Progressions and its clients' levels (stage 93 step 2, ADR 1270): a progression added as
        // the bank is, a level set or moved for a client it looks after, and where they stand.
        "x.programs.progressionWrite",
        "x.programs.levelSet",
        "x.programs.levelMove",
        "x.programs.levels",
        "x.programs.levelCounts",
        // A member's own pick of a starting level on an online program (stage 93 step 19), as
        // the level operations are.
        "x.programs.levelPick",
        // Their clients' weekly updates: read, answered and set up (stage 176).
        "x.programs.updates",
        "x.programs.updateHistory",
        "x.programs.updateReply",
        "x.programs.updateExcuse",
        "x.programs.updateMessage",
        "x.programs.updateSetUps",
        "x.programs.updateSave",
        "screens.mine",
        // Its menu of them (stage 79, ADR 1000).
        "places.mine",
        // A client's own file on a private record (stage 172, ADR 2320): keeping one on a client's
        // body scan and opening it. The host serves it to the record's readers alone.
        "photo.checkUpload",
        "photo.open",
        "photo.serve",
        "photo.upload",
        // A client's test results, body scans and goals (stage 172, ADRs 2321 and 2322).
        "x.programs.clientScanAdd",
        "x.programs.clientScanRemove",
        "x.programs.clientTargetRemove",
        "x.programs.clientTargetSave",
        "x.programs.resultRemove",
        "x.programs.resultSave",
        "x.programs.scans",
        "x.programs.targets",
        "x.programs.tests",
        "x.programs.workoutResult",
        // The organisation's time zone alone, the gym's day (ADR 0402 amended 2026-12-22).
        "settings.timezone",
        // Its own Today (stage 60, ADR 0874), each item gated by what the account could already
        // call.
        "today.get",
        "today.rows",
        // Daily checklists' tools open to every staff account (anyStaff, ADR 0652): their host
        // operations answer with only the checklists the account may do.
        "x.dailychecks.day",
        "x.dailychecks.done",
        "x.dailychecks.tick",
        "x.dailychecks.today",
        // Stock's tools for a place's holder (anyStaff, stage 105): each answers only for a place
        // the account is named on, and a coach is named on none.
        "x.stockkeeping.countMine",
        "x.stockkeeping.myPlaces",
        "x.stockkeeping.myStockAt",
        "x.stockkeeping.myStocktake",
        "x.stockkeeping.myTransfers",
        "x.stockkeeping.partsToAsk",
        // Knowledge's own list and confirm (anyStaff, ADR 0706): the host's ack.mine and
        // ack.confirm decide what is the account's.
        "x.knowledge.confirm",
        "x.knowledge.toRead",
        "x.programs.history",
        "x.programs.logAdd",
        "x.programs.logRemove",
        "x.programs.logUpdate",
        "x.programs.progress",
        "x.programs.sessionComplete",
        // Where a client stands on an exercise, beside it in the builder (the sheet).
        "x.programs.standing",
        "x.programs.sessionGet",
        "x.programs.today",
      ].sort(),
    );
    const all: AnyOperation[] = [
      ...coreRegistry.list(),
      ...(await loadExtensionOperations(db.query)),
    ];
    expect(all.some((op) => op.name === "x.programs.logAdd")).toBe(true);
    // Bookings is installed too (Programs requires it): the coach is one role with Bookings'
    // (ADR 0990), so its holder also has Bookings' part, the day's classes and ticking names.
    const BOOKINGS_PART = new Set(
      (roles.roles.find((r) => r.name === "bookings.staffmember")?.operations ?? []) as string[],
    );
    expect([...BOOKINGS_PART].filter((n) => n.startsWith("x.bookings.")).sort()).toEqual([
      // Booking someone in (stage 79 step 12).
      "x.bookings.bookFor",
      // A class's people in an emergency (stage 178): only on the class's own day.
      "x.bookings.careOf",
      // How somebody has the things a class needs, asked as they are booked in (stage 179).
      "x.bookings.changeGear",
      // Their own one to ones: the list, one of them, marking it and booking the next (stage 152).
      "x.bookings.coachBookNext",
      // The same client every week, and who is due a review: their own clients only (stage 174).
      "x.bookings.coachHoldWeekly",
      "x.bookings.coachMark",
      "x.bookings.coachOneToOne",
      "x.bookings.coachOneToOnes",
      "x.bookings.coachReviews",
      "x.bookings.coachStopWeekly",
      "x.bookings.coachTimes",
      "x.bookings.coachWeeklyTimes",
      "x.bookings.day",
      // The day's locations, to choose one (stage 168).
      "x.bookings.dayLocations",
      "x.bookings.findPeople",
      // Someone whose place was given away, let back in (stage 173).
      "x.bookings.letBackIn",
      "x.bookings.markAll",
      "x.bookings.markAttended",
      "x.bookings.markNoShow",
      // Their own page: read it and change their own words (stage 186).
      "x.bookings.myCoachPage",
      "x.bookings.myCoachPageSave",
      "x.bookings.roster",
      // The groups of a class, for that day (stage 173).
      "x.bookings.setGroup",
      "x.bookings.undoAttended",
      "x.bookings.whatToBring",
    ]);
    // The texts of the people it looks after, to read (stage 98, ADR 1320 as amended): reached
    // only by the two parts together (Bookings' basics and Programs' looks-after limit), so
    // neither part's list in roles.json holds it. Tested below; nothing else of texts is reached.
    const BOTH_PARTS = new Set([
      "text.thread",
      // And its private chats with those people (stage 159, ADR 2194): each holds the same limit
      // (packages/core/test/private-chats.test.ts).
      "chat.get",
      "chat.list",
      "chat.markRead",
      "chat.report",
      "chat.send",
    ]);
    const leaked: string[] = [];
    for (const op of all) {
      if (COACH_MAY.has(op.name) || BOOKINGS_PART.has(op.name) || BOTH_PARTS.has(op.name)) continue;
      const outcome = await refusal(run(op.name, {}, staff(kim))).catch(() => ({ code: "ran" }));
      if (outcome.code !== "forbidden" && outcome.code !== "unknown_operation") {
        leaked.push(`${op.name}: ${outcome.code}`);
      }
    }
    expect(leaked).toEqual([]);
    // Its reads are its assignments and sessions, the bank, and the programs it may change: not
    // class types or sets as records, and nothing of the core's.
    for (const object of ["person", "organisation", "task", CLASSTYPE, LOG]) {
      for (const name of ["record.get", "record.list"]) {
        expect(
          await refusal(run(name, { object, id: "rec_x" }, staff(kim))),
          `${name} ${object}`,
        ).toMatchObject({ code: "forbidden" });
      }
    }
    // A program it may not change is not found (ADR 1001).
    expect(
      (await refusal(run("record.get", { object: PROGRAM, id: "rec_x" }, staff(kim)))).code,
    ).toBe("not_found");
    // Not the builder's draft, the program operations an agent loads programs with, or a class's tools.
    for (const [name, input] of [
      ["x.programs.classToday", { classTypeId: classType }],
      ["x.programs.draft", { brief: "Four weeks of pressing" }],
      [
        "x.programs.programSave",
        { program: { title: "P", kind: "class", weeks: [{ sessions: [] }] } },
      ],
      ["x.programs.programGet", { programId: clientProgram }],
      ["person.get", { id: ada.personId }],
      ["person.list", {}],
      ["record.update", { object: SESSION, id: "rec_x", values: { state: "done" } }],
      ["record.delete", { object: PROGRAM, id: clientProgram }],
      ["record.delete", { object: EXERCISE, id: bank.pike }],
      ["query.sql", { sql: "SELECT 1" }],
    ] as const) {
      expect([name, (await refusal(run(name, input, staff(kim)))).code]).toEqual([
        name,
        "forbidden",
      ]);
    }
  }, 180_000);

  it("ends with the assignment and follows its coach, on the next call", async () => {
    const other = await staffAccount("Coach Lee");
    await run("user.setPackRole", { id: other.id, role: "programs.staffmember" }, staff(admin));
    const lee = { ...other, role: "viewer" as const };
    const list = async (who: ActingUser) =>
      (await run<Page>("record.list", { object: ASSIGNMENT }, staff(who))).items.map((a) => a.id);
    expect(await list(lee)).toEqual([]);
    // Ben gets a coach: Lee now reaches him, Kim still does not.
    await setCoach(benAssignment, lee.id);
    expect(await list(lee)).toEqual([benAssignment]);
    expect(await list(kim)).not.toContain(benAssignment);
    // His program ends: Lee reaches nothing of his again.
    await run(
      "record.update",
      { object: ASSIGNMENT, id: benAssignment, from: "active", values: { state: "ended" } },
      staff(admin),
    );
    expect(await list(lee)).toEqual([]);
    const [benMon] = await sessionsOf(benAssignment);
    expect(
      (await refusal(run("record.get", { object: SESSION, id: benMon?.id }, staff(lee)))).code,
    ).toBe("not_found");
  });

  it("follows a tool run into what it calls, and refuses what it cannot check", async () => {
    const limit: LooksAfterLimit = {
      userId: kim.id,
      teams: [
        {
          object: ASSIGNMENT,
          person: "person",
          staff: ["coach"],
          live: { field: "state", states: ["generating", "active"] },
        },
      ],
      reach: { [ASSIGNMENT]: "person", [SESSION]: "person", [LOG]: "person" },
    };
    const [benMon] = await sessionsOf(benAssignment);
    const [adaMon] = await sessionsOf(adaAssignment);
    // A member of staff whose call carries the limit (as a coach's tool run does) is held to it.
    expect(
      JSON.stringify(
        await refusal(
          run(
            "x.programs.sessionGet",
            { sessionId: benMon?.id },
            staff(plain, { roleLooksAfter: limit }),
          ),
        ),
      ),
    ).toContain("not_found");
    await run(
      "x.programs.sessionGet",
      { sessionId: adaMon?.id },
      staff(plain, { roleLooksAfter: limit }),
    );
    expect(
      (
        await refusal(
          run("record.count", { object: SESSION }, staff(plain, { roleLooksAfter: limit })),
        )
      ).code,
    ).toBe("forbidden");
    // Many at once are held one by one (ADR 1001): a set about nobody it looks after is not found.
    expect(
      (
        await refusal(
          run(
            "record.createMany",
            { object: LOG, records: [{}] },
            staff(plain, { roleLooksAfter: limit }),
          ),
        )
      ).code,
    ).toBe("not_found");
    // A delete is held as an update is: a set about someone else is not found.
    expect(
      (
        await refusal(
          run(
            "record.delete",
            { object: LOG, id: "rec_x" },
            staff(plain, { roleLooksAfter: limit }),
          ),
        )
      ).code,
    ).toBe("not_found");
    // A new set must be about one of the People; an update may not point a record at another.
    const values = {
      label: "A1 set 9",
      session: adaMon?.id,
      exercise: bank.row,
      date: START,
      person: ben.personId,
    };
    expect(
      (
        await refusal(
          run("record.create", { object: LOG, values }, staff(plain, { roleLooksAfter: limit })),
        )
      ).code,
    ).toBe("not_found");
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: SESSION, id: adaMon?.id, values: { person: ben.personId } },
            staff(plain, { roleLooksAfter: limit }),
          ),
        )
      ).code,
    ).toBe("not_found");
    // The list's limit is one subquery: its bound values are the account and the live states,
    // however many People it looks after (one bound list).
    const where = looksAfterWhere(limit, SESSION, "s");
    expect(where?.compile(db.query).parameters).toEqual([kim.id, "generating", "active"]);
    expect(looksAfterWhere(limit, EXERCISE, "e")).toBeUndefined();
  });

  it("who a client's coach is, is a person's choice: anyone else's change waits for one", async () => {
    // Review of #392, finding 1: a member's assistant named Kim coach of Ben's program and Kim
    // reached his sessions at once. Now the write waits for a person, and nothing changes meanwhile.
    const nadia = await staffAccount("Nadia");
    const [eve] = [await createCustomer(admin, "eve", "Eve")];
    const eves = await assign({ programId: clientProgram, personId: eve.personId });
    const sessions = async () =>
      (
        await run<Page>(
          "record.list",
          { object: SESSION, filter: { field: "assignment", op: "eq", value: eves } },
          staff(kim),
        )
      ).items;
    expect(await sessions()).toEqual([]);
    for (const actor of [
      { actor: "assistant" as const, origin: { surface: "assistant" as const } },
      { actor: "mcp" as const, origin: { surface: "mcp" as const } },
    ]) {
      expect(
        await refusal(
          run(
            "record.update",
            { object: ASSIGNMENT, id: eves, values: { coach: kim.id } },
            staff(nadia, actor),
          ),
        ),
        actor.actor,
      ).toMatchObject({ code: "pending_approval" });
    }
    expect(await sessions()).toEqual([]);
    // Code cannot set it on its own either: an assignment created with a coach by an AI waits too.
    expect(
      await refusal(
        run(
          "record.create",
          {
            object: ASSIGNMENT,
            values: {
              title: "Sneaky",
              program: clientProgram,
              person: eve.personId,
              coach: kim.id,
              startDate: START,
            },
          },
          staff(nadia, { actor: "assistant", origin: { surface: "assistant" } }),
        ),
      ),
    ).toMatchObject({ code: "pending_approval" });
    // A person (any member of staff, in the admin) names the coach: Kim reaches Eve's sessions.
    await run(
      "record.update",
      { object: ASSIGNMENT, id: eves, values: { coach: kim.id } },
      staff(nadia),
    );
    expect(await sessions()).toHaveLength(4);
    await setCoach(eves, null);
    expect(await sessions()).toEqual([]);
  });

  it("fails closed: under the limit only the record operations it checks run (review finding 2)", async () => {
    const limit: LooksAfterLimit = {
      userId: kim.id,
      teams: [{ object: ASSIGNMENT, person: "person", staff: ["coach"] }],
      reach: { [SESSION]: "person" },
    };
    const [benMon] = await sessionsOf(benAssignment);
    const held = staff(plain, { roleLooksAfter: limit });
    // Operations that name records under another key than `object` are refused, not let through.
    for (const [name, input] of [
      ["task.create", { title: "Call Ben", links: [{ object: SESSION, id: benMon?.id }] }],
      ["task.create", { title: "No links at all" }],
      ["person.list", {}],
      ["record.count", { object: EXERCISE }],
    ] as const) {
      expect([name, (await refusal(run(name, input, held))).code]).toEqual([name, "forbidden"]);
    }
    // What it checks still runs: an object it does not limit, and the account's own screens.
    await run("record.list", { object: EXERCISE }, held);
    await run("screens.mine", {}, held);
    // The limit is the role's own pack's: another pack's tool the role reaches (Daily checklists'
    // anyStaff `today`, ADR 0652) runs without it, so its host operation (`checklist.today`) is not
    // refused; Programs' own tools carry it.
    const rights = await loadStaffRights(db.query, kim.id);
    const tool = (name: string) => ({ name }) as AnyOperation;
    expect(roleLooksAfterFor(rights, tool("x.dailychecks.today"), kim.id)).toBeUndefined();
    expect(roleLooksAfterFor(rights, tool("x.programs.sessionGet"), kim.id)).toMatchObject({
      userId: kim.id,
    });
    expect(roleLooksAfterFor(rights, tool("record.list"), kim.id)).toMatchObject({
      userId: kim.id,
    });
  });

  it("a team and a limit are a shipped pack's, and their mistakes are named", async () => {
    // Programs relates to Bookings' class type, which it requires (stage 78, ADR 0980), and
    // numbers its series (ADR 1290), and reads a dated class's weekly class (issue #909).
    const BOOKINGS = { knownObjects: ["bookings.classtype", "bookings.series", "bookings.class"] };
    const manifest = toManifest(programsPack);
    expect(validateManifest(manifest, BOOKINGS).issues).toEqual([]);
    const broken = structuredClone(manifest);
    const assignment = broken.objects.assignment as { team?: Record<string, unknown> };
    assignment.team = { person: "classType", staff: ["assignedByName"], live: ["gone"] };
    (broken.roles.staffmember as { looksAfter?: Record<string, string> }).looksAfter = {
      "programs.session": "classType",
      "bookings.class": "person",
    };
    const messages = validateManifest(broken, BOOKINGS).issues.map(
      (i) => `${i.path}: ${i.message}`,
    );
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^objects\.assignment\.team\.person: .*relation field .* to person/),
        expect.stringMatching(/^objects\.assignment\.team\.staff\.0: .*user field/),
        expect.stringMatching(/^objects\.assignment\.team\.live\.0: "gone" is not a state/),
        expect.stringMatching(/^roles\.staffmember\.looksAfter\.programs\.session: .*to person/),
        expect.stringMatching(/^roles\.staffmember\.looksAfter\.bookings\.class: .*not an object/),
      ]),
    );
    const loose = structuredClone(manifest);
    const coachField = (loose.objects.assignment as { fields: Record<string, unknown> }).fields
      .coach as { personApproves?: boolean };
    delete coachField.personApproves;
    expect(validateManifest(loose, BOOKINGS).issues.map((i) => `${i.path}: ${i.message}`)).toEqual([
      expect.stringMatching(/^objects\.assignment\.team\.staff\.0: .*a person approves/),
    ]);
    const noTeam = structuredClone(manifest);
    delete (noTeam.objects.assignment as { team?: unknown }).team;
    expect(validateManifest(noTeam, BOOKINGS).issues.map((i) => i.path)).toContain(
      "roles.staffmember.looksAfter",
    );
    // Code written in the app cannot say who looks after whom.
    const runtime = await checkManifest(
      db.query,
      "teamrun",
      { ...manifest, id: "teamrun", roles: {}, screens: {} },
      new Date().toISOString(),
      { source: "runtime" },
    );
    expect(runtime.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "outside_audience", path: "objects.assignment.team" }),
      ]),
    );
  });
});

// ADR 0990 and the review of #571 (L4): with Bookings installed too, the coach is one role. Each
// part holds its own limit for whichever spelling the account holds, called end to end: Kim
// (`programs.staffmember`) has Bookings' class list for today's classes only, and Lee
// (`bookings.staffmember`) has Programs' client tools for the clients assigned to Lee only.
describe("one coach role with Bookings (ADR 0990)", () => {
  const HOUR = 3_600_000;
  const klass = (startsInMs: number) => {
    const startsAt = new Date(Date.now() + startsInMs).toISOString();
    return create(admin, "bookings.class", {
      classType,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
      timezone: "Australia/Sydney",
      places: 10,
    });
  };

  it("a programs.staffmember holder reads every day's class lists (stage 79 step 12)", async () => {
    // Running now: today's in any zone. Three days ahead: never today's, read all the same.
    const now = await klass(-10 * 60_000);
    const ahead = await klass(3 * 24 * HOUR);
    const roster = await run<{ bookings: unknown[] }>(
      "x.bookings.roster",
      { classId: now },
      staff(kim),
    );
    expect(roster.bookings).toEqual([]);
    for (const id of [now, ahead]) {
      expect(
        (await run<{ id: string }>("record.get", { object: "bookings.class", id }, staff(kim))).id,
      ).toBe(id);
    }
    expect(
      (await run<{ bookings: unknown[] }>("x.bookings.roster", { classId: ahead }, staff(kim)))
        .bookings,
    ).toEqual([]);
    const listed = await run<Page>(
      "record.list",
      { object: "bookings.class", limit: 100 },
      staff(kim),
    );
    expect(listed.items.map((c) => c.id)).toEqual(expect.arrayContaining([now, ahead]));
  });

  it("sees the faces on today's classes, and not a client's who is on none (stage 173)", async () => {
    const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });
    const dee = await createCustomer(admin, "dee", "Dee");
    const eve = await createCustomer(admin, "eve", "Eve");
    // Eve is Kim's own client, on no class today.
    await setCoach(await assign({ programId: clientProgram, personId: eve.personId }), kim.id);
    const now = await klass(-10 * 60_000);
    await run(
      "x.bookings.bookFor",
      { classId: now, personId: dee.personId, paidAtDesk: true },
      staff(admin),
    );
    const at = new Date().toISOString();
    for (const { personId } of [dee, eve]) {
      await rawSql.run(
        `INSERT INTO core_member_file (id, use, person_id, user_id, type, key, bytes, width, height,
           small_key, small_bytes, attached_at, created_at)
         VALUES (?, 'profile', ?, ?, 'image/jpeg', ?, 10, 8, 8, ?, 5, ?, ?)`,
        `mfl_${personId.slice(4)}`,
        personId,
        admin.id,
        `photos/${personId}.jpg`,
        `photos/${personId}-small.jpg`,
        at,
        at,
      );
    }
    const mine = { ...staff(kim), photoLinks: links };
    const { items } = await run<{ items: { person: string; url: string }[] }>(
      "photo.profile.get",
      { people: [dee.personId, eve.personId] },
      mine,
    );
    expect(items.map((i) => i.person)).toEqual([dee.personId]);
    const url = new URL(String(items[0]?.url), "https://gym.test");
    const sent = await run<{ key: string }>(
      "photo.serve",
      {
        id: url.pathname.split("/").at(-1),
        size: "large",
        until: Number(url.searchParams.get("until")),
        signature: url.searchParams.get("signature"),
      },
      mine,
    );
    expect(sent.key).toBe(`photos/${dee.personId}.jpg`);
  });

  it("a bookings.staffmember holder reaches only the clients assigned to them", async () => {
    let lee = await staffAccount("Coach Lee");
    await run("user.setPackRole", { id: lee.id, role: "bookings.staffmember" }, staff(admin));
    lee = { ...lee, role: "viewer" };
    const adaMon = (await sessionsOf(adaAssignment))[0];
    // Kim's client, not Lee's: nothing of hers, by a tool or a read.
    expect(
      JSON.stringify(
        await refusal(run("x.programs.sessionGet", { sessionId: adaMon?.id }, staff(lee))),
      ),
    ).toContain("not_found");
    expect(
      (await refusal(run("record.get", { object: SESSION, id: adaMon?.id }, staff(lee)))).code,
    ).toBe("not_found");
    expect(
      (await run<Page>("record.list", { object: SESSION, limit: 100 }, staff(lee))).items,
    ).toEqual([]);
    // A new client, Cy, assigned to Lee: Cy's sessions, and still none of Ada's.
    const cy = await createCustomer(admin, "cy", "Cy");
    const cyAssignment = await assign({ programId: clientProgram, personId: cy.personId });
    await setCoach(cyAssignment, lee.id);
    const cys = (await sessionsOf(cyAssignment)).map((s) => s.id).sort();
    const got = await run<{ session: { id: string } }>(
      "x.programs.sessionGet",
      { sessionId: cys[0] },
      staff(lee),
    );
    expect(got.session.id).toBe(cys[0]);
    const theirs = (await run<Page>("record.list", { object: SESSION, limit: 100 }, staff(lee)))
      .items;
    expect(theirs.map((s) => s.id).sort()).toEqual(cys);
  });
});

// Stage 79 step 12 (the owner's decisions of 2026-11-30): under Members a coach finds anyone by
// name with the basics (what they hold, their bookings), and reads notes only about the people
// they look after. Their primary phone (the owner, 2026-12-01); never another phone, an address, a
// payment, an order or the rest of the record.
describe("Members for a coach: anyone by name, with the basics (stage 79 step 12)", () => {
  it("finds anyone by name, and reads the basics; notes only of the people the coach looks after", async () => {
    const HOUR = 3_600_000;
    const startsAt = new Date(Date.now() + 2 * 24 * HOUR).toISOString();
    const klass = await create(admin, "bookings.class", {
      classType,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
      timezone: "Australia/Sydney",
      places: 10,
    });
    const booked = await run<{ result: string; bookingId: string }>(
      "x.bookings.bookFor",
      { classId: klass, personId: ben.personId, paidAtDesk: true },
      staff(admin),
    );
    expect(booked.result).toBe("booked");
    // Two phones: the primary one is the basics', the other is not.
    await run(
      "person.update",
      {
        id: ben.personId,
        phones: [{ number: "+61 400 000 111", primary: true }, { number: "+61 400 000 222" }],
      },
      staff(admin),
    );
    for (const who of [ada, ben]) {
      await run(
        "activity.log",
        {
          type: "note",
          body: `A note about ${who.personId}`,
          links: [{ object: "person", id: who.personId }],
        },
        staff(admin),
      );
    }
    const found = await run<{ items: { id: string; name: string | null }[] }>(
      "person.find",
      { query: "Ben" },
      staff(kim),
    );
    expect(found.items.map((p) => p.id)).toContain(ben.personId);
    expect(Object.keys(found.items[0] ?? {}).sort()).toEqual(["email", "id", "name"]);

    // Ben is not Kim's client: the basics, his booking, and no notes.
    const benBasics = await run<Record<string, unknown>>(
      "person.basics",
      { id: ben.personId },
      staff(kim),
    );
    expect(Object.keys(benBasics).sort()).toEqual(
      ["bookings", "email", "holds", "id", "looksAfter", "name", "notes", "onHold", "phone"].sort(),
    );
    expect(benBasics).toMatchObject({ id: ben.personId, looksAfter: false, notes: null });
    expect(benBasics.bookings).toEqual([
      expect.objectContaining({ id: booked.bookingId, at: startsAt, state: "booked" }),
    ]);
    // Their primary phone (the owner, 2026-12-01), and no price, amount or address.
    expect(benBasics.phone).toBe("+61 400 000 111");
    expect(JSON.stringify(benBasics)).not.toMatch(
      /price|amount|currency|address|\+61 400 000 222/i,
    );

    // Ada is: her notes come with her.
    const adaBasics = await run<{ looksAfter: boolean; notes: { body: string | null }[] | null }>(
      "person.basics",
      { id: ada.personId },
      staff(kim),
    );
    expect(adaBasics.looksAfter).toBe(true);
    expect(adaBasics.notes?.map((n) => n.body)).toEqual([`A note about ${ada.personId}`]);

    // Nothing else of a Person: not the record, the list, its timeline, orders or payments.
    for (const [name, input] of [
      ["person.get", { id: ben.personId }],
      ["person.list", {}],
      ["activity.list", { object: "person", id: ben.personId }],
      ["order.list", {}],
      ["subscription.list", {}],
      ["search.global", { query: "Ben" }],
    ] as const) {
      const error = await refusal(run(name, input, staff(kim)));
      expect([name, error.code]).toEqual([
        name,
        expect.stringMatching(/forbidden|unknown_operation/),
      ]);
    }
  });

  it("is a role's reach only when a part declares it: a member of staff reads it, the AI does not", async () => {
    const out = await run<{ looksAfter: boolean; notes: unknown[] | null }>(
      "person.basics",
      { id: ben.personId },
      staff(plain),
    );
    expect(out.looksAfter).toBe(true);
    expect(Array.isArray(out.notes)).toBe(true);
    expect(
      (
        await refusal(
          run("person.basics", { id: ben.personId }, staff(kim, { actor: "assistant" })),
        )
      ).code,
    ).toBe("forbidden");
  });
});

// Stage 98 (ADR 1320 as amended on 2026-12-22; the owner's answer: "Yes, let coaches"): a coach
// reads the texts of the people they look after, and nobody else's. To read only: the role is
// given no box to write in, and the list of people with texts, sending and saved messages stay
// closed to it. The reach is the looks-after limit's, so it ends with the assignment.
describe("Texts for a coach: the people they look after, to read (stage 98)", () => {
  type Thread = {
    person: { id: string; number: string | null };
    items: { body: string }[];
    writer: unknown;
  };
  const thread = (personId: string, as: ReturnType<typeof staff>) =>
    run<Thread>("text.thread", { personId, limit: 100 }, as);

  beforeAll(async () => {
    for (const who of [ada, ben]) {
      await recordSentText(db.query, {
        personId: who.personId,
        body: `A text to ${who.personId}`,
        source: "staff",
        authorUserId: admin.id,
        status: "sent",
        segments: 1,
        numberHash: `hash-${who.personId}`,
        externalKey: `staff:coach-test-${who.personId}`,
        occurredAt: new Date().toISOString(),
      });
    }
  });

  it("reads the texts of a person they look after, with no box to write in", async () => {
    const out = await thread(ada.personId, staff(kim));
    expect(out.person.id).toBe(ada.personId);
    expect(out.items.map((m) => m.body)).toEqual([`A text to ${ada.personId}`]);
    expect(out.writer).toBeNull();
    // No phone number comes with the texts: a coach's view of a phone is the basics' alone.
    await run(
      "person.update",
      { id: ada.personId, phones: [{ number: "+61 400 000 333", primary: true }] },
      staff(admin),
    );
    expect((await thread(ada.personId, staff(kim))).person.number).toBeNull();
    expect((await thread(ada.personId, staff(plain))).person.number).toBe("+61 400 000 333");
    // A member of staff with no pack role reads the same texts and may write.
    expect((await thread(ada.personId, staff(plain))).writer).not.toBeNull();
  });

  it("is refused anyone else's: their texts are not found", async () => {
    expect((await refusal(thread(ben.personId, staff(kim)))).code).toBe("not_found");
    // A person who does not exist reads the same as one who is not theirs.
    expect((await refusal(thread("per_nobody", staff(kim)))).code).toBe("not_found");
  });

  it("sends nothing, and reaches no list of people and no saved message", async () => {
    for (const [name, input] of [
      ["text.send", { personId: ada.personId, words: "Hi", when: "now" }],
      ["text.people", { needsReply: false, limit: 100 }],
      ["text.preview", { words: "Hi", personIds: [ada.personId], campaign: false }],
      ["text.saved.list", {}],
      ["text.saved.save", { name: "Late", words: "Running late" }],
      ["text.unmatched", {}],
    ] as const) {
      expect([name, (await refusal(run(name, input, staff(kim)))).code]).toEqual([
        name,
        "forbidden",
      ]);
    }
  });

  it("is the person's alone: not an AI acting for the coach, nor a viewer with no pack role", async () => {
    expect((await refusal(thread(ada.personId, staff(kim, { actor: "assistant" })))).code).toBe(
      "forbidden",
    );
    const viewer = await staffAccount("A viewer", "viewer");
    expect((await refusal(thread(ada.personId, staff(viewer)))).code).toBe("forbidden");
  });

  it("ends with the assignment: no longer their coach, no longer their texts", async () => {
    await setCoach(adaAssignment, null);
    try {
      expect((await refusal(thread(ada.personId, staff(kim)))).code).toBe("not_found");
    } finally {
      await setCoach(adaAssignment, kim.id);
    }
    expect((await thread(ada.personId, staff(kim))).items).toHaveLength(1);
  });
});

// Stage 79 step 12 (ADR 1001; the owner's words: a coach "builds programs for own clients", and
// adds to the exercise bank; class programs are the owner's). The coach makes client programs,
// changes, publishes and assigns those they made or that a client they look after has, and adds
// exercises without changing what is in the bank. Everything else is refused by the host.
describe("Programs for a coach: their clients' programs and adding to the bank (ADR 1001)", () => {
  it("makes client programs only, never a class or a course one", async () => {
    const made = await run<{ id: string }>(
      "record.create",
      { object: PROGRAM, values: { title: "Kim's own", kind: "client", layout: twoWeeks(bank) } },
      staff(kim),
    );
    expect(made.id).toBeTruthy();
    for (const kind of ["class", "course"]) {
      const error = await refusal(
        run("record.create", { object: PROGRAM, values: { title: kind, kind } }, staff(kim)),
      );
      expect([kind, error.code, error.details?.rule]).toEqual([kind, "forbidden", "role_writes"]);
    }
    // A program with no kind is not one it may make either.
    expect(
      (
        await refusal(
          run("record.create", { object: PROGRAM, values: { title: "No kind" } }, staff(kim)),
        )
      ).code,
    ).toBe("forbidden");
    // Its own may not become a class program.
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: PROGRAM, id: made.id, values: { kind: "class" } },
            staff(kim),
          ),
        )
      ).details?.rule,
    ).toBe("role_writes");
  });

  it("changes and publishes any client program (shared templates), never a class one, and assigns only to its clients", async () => {
    const lee = await staffAccount("Coach Lee B");
    await run("user.setPackRole", { id: lee.id, role: "programs.staffmember" }, staff(admin));
    const leeAsCoach = { ...lee, role: "viewer" as const };
    const theirs = await run<{ id: string }>(
      "record.create",
      { object: PROGRAM, values: { title: "Lee's", kind: "client", layout: twoWeeks(bank) } },
      staff(leeAsCoach),
    );
    const own = await run<{ id: string }>(
      "record.create",
      { object: PROGRAM, values: { title: "Kim's next", kind: "client", layout: twoWeeks(bank) } },
      staff(kim),
    );
    // Its own: changed and published.
    await run(
      "record.update",
      { object: PROGRAM, id: own.id, values: { title: "Kim's" } },
      staff(kim),
    );
    await run("record.publish", { object: PROGRAM, id: own.id }, staff(kim));
    // Another coach's client program: a shared template (the owner, 2026-12-01), read, changed
    // and published.
    expect(
      (await run<{ id: string }>("record.get", { object: PROGRAM, id: theirs.id }, staff(kim))).id,
    ).toBe(theirs.id);
    await run(
      "record.update",
      { object: PROGRAM, id: theirs.id, values: { title: "Lee's, improved by Kim" } },
      staff(kim),
    );
    await run("record.publish", { object: PROGRAM, id: theirs.id }, staff(kim));
    await run("record.versions", { object: PROGRAM, id: theirs.id }, staff(kim));
    const listed = (await run<Page>("record.list", { object: PROGRAM, limit: 100 }, staff(kim)))
      .items;
    expect(listed.map((p) => p.id)).toEqual(expect.arrayContaining([own.id, theirs.id]));
    // Every program listed is a client one.
    expect(listed.every((p) => p.values.kind === "client")).toBe(true);
    // A class program, even one assigned to a class it coaches: the owner's, invisible and refused.
    expect(listed.map((p) => p.id)).not.toContain(classProgram);
    for (const [name, input] of [
      ["record.get", { object: PROGRAM, id: classProgram }],
      ["record.update", { object: PROGRAM, id: classProgram, values: { title: "x" } }],
      ["record.publish", { object: PROGRAM, id: classProgram }],
      ["record.versions", { object: PROGRAM, id: classProgram }],
    ] as const) {
      expect([name, (await refusal(run(name, input, staff(kim)))).code]).toEqual([
        name,
        "not_found",
      ]);
    }
    // The admin's client program that a client Kim looks after (Ada) has: Kim may change it.
    expect(listed.map((p) => p.id)).toContain(clientProgram);
    await run(
      "record.update",
      { object: PROGRAM, id: clientProgram, values: { guidance: "Kim's note" } },
      staff(kim),
    );
    // What the host would let it do, for the builder to offer only that.
    const access = await run<{
      records: { create: boolean; change: string[]; publish: string[] }[];
    }>(
      "access.mine",
      { records: [{ object: PROGRAM, ids: [own.id, theirs.id, clientProgram, classProgram] }] },
      staff(kim),
    );
    expect(access.records[0]?.create).toBe(true);
    expect(access.records[0]?.change.sort()).toEqual([own.id, theirs.id, clientProgram].sort());
    // Assigning: to a client it looks after, yes; to anyone else, no.
    await run(
      "x.programs.assign",
      { programId: own.id, personId: ada.personId, startDate: START },
      staff(kim),
    );
    const notTheirs = await refusal(
      run(
        "x.programs.assign",
        { programId: own.id, personId: ben.personId, startDate: START },
        staff(kim),
      ),
    );
    expect(notTheirs.code).toMatch(/not_found|forbidden|extension_error/);
    expect(
      (
        await run<Page>(
          "record.list",
          { object: ASSIGNMENT, filter: { field: "person", op: "eq", value: ben.personId } },
          staff(admin),
        )
      ).items.filter((a) => a.values.program === own.id),
    ).toEqual([]);
  });

  it("adds to the bank, and changes or removes nothing there", async () => {
    const added = await run<{ id: string }>(
      "record.create",
      { object: EXERCISE, values: { name: "Kim's wall walk", measure: "reps" } },
      staff(kim),
    );
    expect(
      (await run<Page>("record.list", { object: EXERCISE, limit: 200 }, staff(kim))).items.map(
        (e) => e.id,
      ),
    ).toEqual(expect.arrayContaining([added.id, bank.pike]));
    for (const id of [added.id, bank.pike]) {
      expect(
        (
          await refusal(
            run("record.update", { object: EXERCISE, id, values: { name: "Renamed" } }, staff(kim)),
          )
        ).code,
      ).toBe("forbidden");
      expect((await refusal(run("record.delete", { object: EXERCISE, id }, staff(kim)))).code).toBe(
        "forbidden",
      );
    }
    const access = await run<{ records: { create: boolean; change: string[] }[] }>(
      "access.mine",
      { records: [{ object: EXERCISE, ids: [added.id, bank.pike] }] },
      staff(kim),
    );
    expect(access.records[0]).toMatchObject({ create: true, change: [] });
  });
});
