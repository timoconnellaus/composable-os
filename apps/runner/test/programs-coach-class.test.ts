// What the Coach role (`programs.staffmember`) can and cannot do with class programs, the Plan
// and the library today (stage 100), in the real host: pinned as it is, not as it should be. Who
// may see and change the library and a class's queue is the owner's decision; a change to this
// file is that decision being made.
//
// Today: a coach reaches no class program (not by a get, a list, a change, a publish or a new
// one), so the class builder opens nothing for them; the class's queue is closed to the role
// (`classQueue`), and the three queue tools the role's `programs:assign` reaches refuse or do
// nothing because the role reads no class program and no class's assignment; the library is closed
// (the two library tools and every record call on `programs.libraryitem`). A member of staff with
// no pack role does all of it but publish.
import { type ActingUser, newId } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import roles from "../../../packages/core/api/v1/roles.json";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  CLASSTYPE,
  create,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  staff,
  twoWeeks,
} from "./programs-fixture.ts";

const LIBRARY = "programs.libraryitem";
let admin: ActingUser;
let kim: ActingUser; // the coach-role account
let plain: ActingUser; // a member of staff with no pack role
let bank: { pike: string; row: string };
let classProgram: string;
let classType: string;
let classAssignment: string;
let item: string;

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

const block = () => twoWeeks(bank).weeks[0]?.sessions[0]?.blocks[0];
/** The code a call was refused with, and a tool's own inside it. */
const refused = async (call: Promise<unknown>) => {
  const r = await refusal(call);
  return r.inner ? `${r.code}: ${String(r.inner)}` : r.code;
};

/** The fixture's two weeks as a class program holds them: numbered sessions, no weekday, no load. */
const classWeeks = (exercises: Parameters<typeof twoWeeks>[0]) =>
  JSON.parse(
    JSON.stringify(twoWeeks(exercises), (key, value) =>
      key === "day" || key === "load" ? undefined : value,
    ),
  ) as ReturnType<typeof twoWeeks>;

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  kim = await staffAccount("Coach Kim");
  await run("user.setPackRole", { id: kim.id, role: "programs.staffmember" }, staff(admin));
  kim = { ...kim, role: "viewer" };
  plain = await staffAccount("Plain member");
  bank = {
    pike: await create(admin, EXERCISE, { name: "Pike press", measure: "reps" }),
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "weight_reps" }),
  };
  classProgram = await create(admin, PROGRAM, {
    title: "Class",
    kind: "class",
    layout: classWeeks(bank),
  });
  await run("record.publish", { object: PROGRAM, id: classProgram }, staff(admin));
  classType = await create(admin, CLASSTYPE, { name: "Handstands", order: 1 });
  classAssignment = (
    await run<{ assignmentId: string }>(
      "x.programs.classNext",
      { classTypeId: classType, startDate: "2099-01-05", programId: classProgram },
      staff(admin),
    )
  ).assignmentId;
  item = (
    await run<{ item: { id: string } }>(
      "x.programs.librarySave",
      { kind: "block", name: "Row and pike", blocks: [block()] },
      staff(admin),
    )
  ).item.id;
}, 180_000);

describe("the Coach role and class programs, the Plan and the library (stage 100), as they are today", () => {
  it("the role's operations hold the three queue tools its permission reaches, and none of the library's", () => {
    const operations =
      (roles as { roles: { name: string; operations: string[] }[] }).roles.find(
        (r) => r.name === "programs.staffmember",
      )?.operations ?? [];
    const stage100 = operations.filter((o) =>
      /x\.programs\.(class(Next|Refresh|Unqueue|Queue)|library)/.test(o),
    );
    expect(stage100.sort()).toEqual([
      "x.programs.classNext",
      "x.programs.classRefresh",
      "x.programs.classUnqueue",
    ]);
  });

  it("a coach reaches no class program: the class builder has nothing to open", async () => {
    const c = staff(kim);
    expect(await refused(run("record.get", { object: PROGRAM, id: classProgram }, c))).toBe(
      "not_found",
    );
    const listed = await run<{ items: { id: string }[] }>("record.list", { object: PROGRAM }, c);
    expect(listed.items.map((p) => p.id)).not.toContain(classProgram);
    expect(
      await refused(
        run(
          "record.update",
          { object: PROGRAM, id: classProgram, values: { sameSession: true } },
          c,
        ),
      ),
    ).toBe("not_found");
    expect(await refused(run("record.publish", { object: PROGRAM, id: classProgram }, c))).toBe(
      "not_found",
    );
    expect(
      await refused(
        run(
          "record.create",
          { object: PROGRAM, values: { title: "Mine", kind: "class", layout: classWeeks(bank) } },
          c,
        ),
      ),
    ).toBe("forbidden");
  });

  it("a coach cannot read or change a class's queue: the Plan shows them no program", async () => {
    const c = staff(kim);
    expect(await refused(run("x.programs.classQueue", { classTypeId: classType }, c))).toBe(
      "forbidden",
    );
    // The role's programs:assign reaches these three; each ends at what the role cannot read.
    expect(
      await refused(
        run(
          "x.programs.classNext",
          { classTypeId: classType, startDate: "2099-03-02", title: "Next one", weeks: 2 },
          c,
        ),
      ),
    ).toBe("extension_error: forbidden");
    expect(
      await refused(
        run(
          "x.programs.classNext",
          { classTypeId: classType, startDate: "2099-03-02", programId: classProgram },
          c,
        ),
      ),
      // Refused where it asks for the gym's day (the organisation's settings, which the role does
      // not read): before the start date was checked against today it ended one step later, at
      // the program it cannot read (not_found). Refused either way.
    ).toBe("extension_error: forbidden");
    expect(
      await refused(run("x.programs.classUnqueue", { assignmentId: classAssignment }, c)),
    ).toBe("extension_error: not_found");
    // classRefresh answers, and brings nothing up to date: it finds no program to read.
    expect(await run("x.programs.classRefresh", { programId: classProgram }, c)).toEqual({
      programVersion: null,
      refreshed: [],
      staleSessionIds: [],
    });
    // Nothing of the class's queue changed.
    const queue = await run<{ queue: { assignmentId: string }[] }>(
      "x.programs.classQueue",
      { classTypeId: classType },
      staff(admin),
    );
    expect(queue.queue.map((q) => q.assignmentId)).toEqual([classAssignment]);
  });

  it("the library is closed to a coach: the Add box, Save to library and the Library screen", async () => {
    const c = staff(kim);
    expect(await refused(run("x.programs.libraryFind", { query: "" }, c))).toBe("forbidden");
    expect(
      await refused(
        run("x.programs.librarySave", { kind: "block", name: "Mine", blocks: [block()] }, c),
      ),
    ).toBe("forbidden");
    expect(await refused(run("record.list", { object: LIBRARY }, c))).toBe("forbidden");
    expect(await refused(run("record.get", { object: LIBRARY, id: item }, c))).toBe("forbidden");
    expect(
      await refused(
        run("record.update", { object: LIBRARY, id: item, values: { name: "Renamed" } }, c),
      ),
    ).toBe("forbidden");
    expect(await refused(run("record.delete", { object: LIBRARY, id: item }, c))).toBe("forbidden");
    const kept = await run<{ values: { name: string } }>(
      "record.get",
      { object: LIBRARY, id: item },
      staff(admin),
    );
    expect(kept.values.name).toBe("Row and pike");
  });

  it("a member of staff with no pack role does all of it but publish", async () => {
    const c = staff(plain);
    await run("record.get", { object: PROGRAM, id: classProgram }, c);
    await run("x.programs.classQueue", { classTypeId: classType }, c);
    const next = await run<{ assignmentId: string; programId: string; published: boolean }>(
      "x.programs.classNext",
      { classTypeId: classType, startDate: "2099-03-02", title: "Next one", weeks: 2 },
      c,
    );
    expect(next.published).toBe(false);
    expect(await refused(run("record.publish", { object: PROGRAM, id: next.programId }, c))).toBe(
      "forbidden",
    );
    const undone = await run<{ removed: boolean }>(
      "x.programs.classUnqueue",
      { assignmentId: next.assignmentId, removeProgram: true },
      c,
    );
    expect(undone.removed).toBe(true);
    const found = await run<{ results: { name: string }[] }>(
      "x.programs.libraryFind",
      { query: "" },
      c,
    );
    expect(found.results.map((r) => r.name)).toContain("Row and pike");
    const saved = await run<{ outcome: string; item: { id: string } }>(
      "x.programs.librarySave",
      { kind: "block", name: "Row and pike, twice", blocks: [block()], answer: "new" },
      c,
    );
    expect(saved.outcome).toBe("saved");
    await run("record.delete", { object: LIBRARY, id: saved.item.id }, c);
  });
});
