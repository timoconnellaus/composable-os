// Rules on a document's content, checked by the host (ADR 1340), on the real host with the
// Programs pack as shipped: a class program's weekday and load are refused on every write
// (issue #907), an empty block at publish only, and neither by a pack's code in the write path.
import type { ActingUser } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  CLASSTYPE,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  staff,
  twoWeeks,
} from "./programs-fixture.ts";

let admin: ActingUser;
let bank: { pike: string; row: string };

/** The fixture's two weeks without what a class program may not hold: numbered, no load. */
const classWeeks = (): Layout =>
  JSON.parse(
    JSON.stringify(twoWeeks(bank), (key, value) =>
      key === "day" || key === "load" ? undefined : value,
    ),
  ) as Layout;
/** Class weeks with one thing put back: a weekday, or a load on the warm-up or a level's set. */
const withDay = (): Layout => {
  const layout = classWeeks();
  const session = layout.weeks[1]?.sessions[0];
  if (session) session.day = 2;
  return layout;
};
const withLoad = (): Layout => {
  const layout = classWeeks();
  const session = layout.weeks[0]?.sessions[1];
  if (session) {
    session.warmup = {
      exercises: [{ exercise: bank.row, sets: [{ kind: "reps", reps: 10, load: 12.5 }] }],
    };
  }
  return layout;
};
/** Class weeks with block B of week 1's first session started by its name alone. */
const withEmptyBlock = (): Layout => {
  const layout = classWeeks();
  layout.weeks[0]?.sessions[0]?.blocks.push({ label: "B", name: "Core", items: [] });
  return layout;
};

/** What a call was refused with, by the rule and the path the host names. */
async function ruleRefusal(call: Promise<unknown>) {
  const r = await refusal(call);
  const details = r.details as { reason?: string; rule?: string; path?: unknown[] } | undefined;
  return {
    code: r.code,
    reason: details?.reason,
    rule: details?.rule,
    path: details?.path?.join("."),
    message: r.message,
  };
}

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  bank = {
    pike: await create(admin, EXERCISE, { name: "Pike press", measure: "reps" }),
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "weight_reps" }),
  };
});

describe("a class program's weekday and load (issue #907)", () => {
  it("are refused by record.create, naming the rule and where", async () => {
    expect(
      await ruleRefusal(
        run(
          "record.create",
          { object: PROGRAM, values: { title: "Days", kind: "class", layout: withDay() } },
          staff(admin),
        ),
      ),
    ).toEqual({
      code: "invalid_input",
      reason: "document_rule",
      rule: "classNoWeekday",
      path: "weeks.1.sessions.0.day",
      message:
        "layout.weeks.1.sessions.0.day: A class program's sessions are numbered 1, 2, 3, with no weekday",
    });
    expect(
      await ruleRefusal(
        run(
          "record.create",
          { object: PROGRAM, values: { title: "Kilos", kind: "class", layout: withLoad() } },
          staff(admin),
        ),
      ),
    ).toMatchObject({
      reason: "document_rule",
      rule: "classNoLoad",
      path: "weeks.0.sessions.1.warmup.exercises.0.sets.0.load",
    });
    // The fixture as written has a weekday on every session and loads: every one is listed.
    const all = await refusal(
      run(
        "record.create",
        { object: PROGRAM, values: { title: "All", kind: "class", layout: twoWeeks(bank) } },
        staff(admin),
      ),
    );
    const faults = (all.details as { faults: { rule: string }[] }).faults;
    expect(faults.filter((f) => f.rule === "classNoWeekday")).toHaveLength(4);
    expect(faults.filter((f) => f.rule === "classNoLoad")).toHaveLength(4);
    expect(all.message).toContain("(and 7 more)");
  });

  it("are a client program's to keep", async () => {
    const id = await create(admin, PROGRAM, {
      title: "Client",
      kind: "client",
      layout: twoWeeks(bank),
    });
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
  });

  it("are refused by record.update, and by turning a client program into a class one", async () => {
    const id = await create(admin, PROGRAM, {
      title: "Class",
      kind: "class",
      layout: classWeeks(),
    });
    expect(
      await ruleRefusal(
        run("record.update", { object: PROGRAM, id, values: { layout: withLoad() } }, staff(admin)),
      ),
    ).toMatchObject({ reason: "document_rule", rule: "classNoLoad" });
    const client = await create(admin, PROGRAM, {
      title: "Was client",
      kind: "client",
      layout: twoWeeks(bank),
    });
    expect(
      await ruleRefusal(
        run(
          "record.update",
          { object: PROGRAM, id: client, values: { kind: "class" } },
          staff(admin),
        ),
      ),
    ).toMatchObject({ reason: "document_rule", rule: "classNoWeekday" });
    // Both written together, clean: allowed.
    await run(
      "record.update",
      { object: PROGRAM, id: client, values: { kind: "class", layout: classWeeks() } },
      staff(admin),
    );
  });

  it("left in a program from before are not read again until the layout or kind is written", async () => {
    const id = await create(admin, PROGRAM, { title: "Old", kind: "class", layout: classWeeks() });
    // A class program written before the rule, with a weekday and kilograms.
    await rawSql.run(
      "UPDATE x_programs_program SET layout = CAST(? AS jsonb) WHERE id = ?",
      JSON.stringify(twoWeeks(bank)),
      id,
    );
    await run(
      "record.update",
      { object: PROGRAM, id, values: { title: "Old, renamed" } },
      staff(admin),
    );
    // Publishing it checks it all.
    expect(
      await ruleRefusal(run("record.publish", { object: PROGRAM, id }, staff(admin))),
    ).toMatchObject({ reason: "document_rule", rule: "classNoWeekday" });
    // The pack's own move to numbered sessions writes the layout, so it is refused while the
    // kilograms are there: the host's refusal comes back through the tool.
    const moved = await refusal(
      run("x.programs.classMove", { programId: id, dryRun: false }, staff(admin)),
    );
    expect(JSON.stringify(moved)).toContain("classNoLoad");
  });

  it("are refused by a restore of a version that holds one", async () => {
    const id = await create(admin, PROGRAM, {
      title: "Versions",
      kind: "class",
      layout: classWeeks(),
    });
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    // Version 1 as a version from before the rule reads: its sessions dated by weekday.
    await rawSql.run(
      "UPDATE core_publish_version SET content = jsonb_set(content, '{layout}', CAST(? AS jsonb)) WHERE object_type = ? AND record_id = ? AND version = 1",
      JSON.stringify(withDay()),
      PROGRAM,
      id,
    );
    expect(
      await ruleRefusal(
        run("record.restoreVersion", { object: PROGRAM, id, version: 1 }, staff(admin)),
      ),
    ).toMatchObject({ reason: "document_rule", rule: "classNoWeekday" });
  });

  it("are refused when an AI asks, before any person is asked", async () => {
    const assistant = staff(admin, {
      actor: "assistant",
      origin: { surface: "assistant", sessionId: `rules-${Date.now()}` },
    });
    expect(
      await ruleRefusal(
        run(
          "record.create",
          { object: PROGRAM, values: { title: "AI", kind: "class", layout: withLoad() } },
          assistant,
        ),
      ),
    ).toMatchObject({ reason: "document_rule", rule: "classNoLoad" });
  });
});

describe("an empty block (stage 100)", () => {
  it("is saved while the program is written, in any kind", async () => {
    const id = await create(admin, PROGRAM, {
      title: "Empty",
      kind: "class",
      layout: withEmptyBlock(),
    });
    await run(
      "record.update",
      { object: PROGRAM, id, values: { title: "Still empty" } },
      staff(admin),
    );
    await create(admin, PROGRAM, {
      title: "Empty client",
      kind: "client",
      layout: withEmptyBlock(),
    });
  });

  it("is refused by record.publish and record.schedulePublish, naming the block", async () => {
    const id = await create(admin, PROGRAM, {
      title: "To publish",
      kind: "class",
      layout: withEmptyBlock(),
    });
    expect(await ruleRefusal(run("record.publish", { object: PROGRAM, id }, staff(admin)))).toEqual(
      {
        code: "invalid_input",
        reason: "document_rule",
        rule: "noEmptyBlock",
        path: "weeks.0.sessions.0.blocks.1.items",
        message:
          "layout.weeks.0.sessions.0.blocks.1.items: A block holds at least one exercise before it is published",
      },
    );
    const at = new Date(Date.now() + 86_400_000).toISOString();
    expect(
      await ruleRefusal(run("record.schedulePublish", { object: PROGRAM, id, at }, staff(admin))),
    ).toMatchObject({ reason: "document_rule", rule: "noEmptyBlock" });
    expect(
      (
        await rawSql.first<{ n: number }>(
          "SELECT count(*) AS n FROM core_publish_version WHERE record_id = ?",
          id,
        )
      )?.n,
    ).toBe(0);
    // Its exercise given, it is published.
    await run(
      "record.update",
      { object: PROGRAM, id, values: { layout: classWeeks() } },
      staff(admin),
    );
    expect(
      (await run<{ version: number }>("record.publish", { object: PROGRAM, id }, staff(admin)))
        .version,
    ).toBe(1);
  });

  it("restored from a version is saved, and refused only when published", async () => {
    const id = await create(admin, PROGRAM, {
      title: "Back",
      kind: "client",
      layout: classWeeks(),
    });
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await rawSql.run(
      "UPDATE core_publish_version SET content = jsonb_set(content, '{layout}', CAST(? AS jsonb)) WHERE object_type = ? AND record_id = ? AND version = 1",
      JSON.stringify(withEmptyBlock()),
      PROGRAM,
      id,
    );
    await run("record.restoreVersion", { object: PROGRAM, id, version: 1 }, staff(admin));
    expect(
      await ruleRefusal(run("record.publish", { object: PROGRAM, id }, staff(admin))),
    ).toMatchObject({ reason: "document_rule", rule: "noEmptyBlock" });
  });
});

describe("deleting a phase (issue #908)", () => {
  const PHASE = "programs.phase";
  let n = 0;
  const phase = async (name: string) => {
    n += 1;
    return create(admin, PHASE, { name: `${name} ${n}`, colour: "sky" });
  };
  const inPhase = (id: string): Layout => ({
    ...classWeeks(),
    phases: [{ phase: id, from: 1, to: 2 }],
  });
  const program = (title: string, phaseId: string) =>
    create(admin, PROGRAM, { title, kind: "class", layout: inPhase(phaseId) });
  const del = (id: string) => run("record.delete", { object: PHASE, id }, staff(admin));
  const phaseOf = async (id: string) =>
    (await run<{ values: { layout: Layout } }>("record.get", { object: PROGRAM, id }, staff(admin)))
      .values.layout.phases?.[0]?.phase;

  it("is refused while a program's working copy names it, naming the programs", async () => {
    const base = await phase("Base");
    const one = await program("Strength term", base);
    const two = await program("Skills term", base);
    const refused = await refusal(del(base));
    expect(refused.code).toBe("invalid_input");
    expect(refused.message).toBe(
      "This phase is in use by 2 programs: Strength term, Skills term. Replace it there first.",
    );
    expect(
      (refused.details as { reason: string; usedBy: { id: string }[] }).usedBy
        .map((u) => u.id)
        .sort(),
    ).toEqual([one, two].sort());
    // A program in the Trash holds it no longer. Its current published version still does, until
    // a later one replaces it: an older version nothing runs is history (ADR 1340, amended
    // 2026-12-22).
    await run("record.delete", { object: PROGRAM, id: two }, staff(admin));
    await run("record.publish", { object: PROGRAM, id: one }, staff(admin));
    const other = await phase("Other");
    await run(
      "record.update",
      { object: PROGRAM, id: one, values: { layout: inPhase(other) } },
      staff(admin),
    );
    expect((await refusal(del(base))).message).toBe(
      "This phase is in use by 1 program: Strength term. Replace it there first.",
    );
    await run("record.publish", { object: PROGRAM, id: one }, staff(admin));
    await del(base);
  });

  /** What the phase editor does (`useDeletePhase`): the tool, then the person's own delete. */
  const screenDelete = async (phaseId: string, replacementId?: string) => {
    const ready = await run<{ deletePhaseId: string }>(
      "x.programs.phaseDelete",
      { phaseId, ...(replacementId ? { replacementId } : {}) },
      staff(admin),
    );
    return del(ready.deletePhaseId);
  };
  const phaseInVersion = async (id: string, version: number) =>
    (
      await run<{ values: { layout: Layout } }>(
        "record.version",
        { object: PROGRAM, id, version },
        staff(admin),
      )
    ).values.layout.phases?.[0]?.phase;

  it("from the screen: a phase only drafts use is replaced in them and deleted", async () => {
    const base = await phase("Base");
    const build = await phase("Build");
    const id = await program("Draft term", base);
    await screenDelete(base, build);
    expect(await phaseOf(id)).toBe(build);
  });

  it("from the screen: a phase a published program uses is refused before anything is written", async () => {
    const base = await phase("Base");
    const build = await phase("Build");
    const id = await program("Published term", base);
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    const refused = await refusal(screenDelete(base, build));
    expect(refused.message).toBe(
      "Published programs use this phase: Published term. Change the phase in each and publish it again, then delete it.",
    );
    expect(refused.details).toMatchObject({
      reason: "published",
      publishAgain: [{ programId: id, title: "Published term" }],
      running: [],
    });
    // Nothing was written: the working copy still names it, and it has no replacement.
    expect(await phaseOf(id)).toBe(base);
    const kept = await run<{ values: { replacedBy: string | null } }>(
      "record.get",
      { object: PHASE, id: base },
      staff(admin),
    );
    expect(kept.values.replacedBy ?? null).toBeNull();
    // Named only in the published version (the working copy changed): still refused, the same way.
    await run(
      "record.update",
      { object: PROGRAM, id, values: { layout: inPhase(build) } },
      staff(admin),
    );
    expect((await refusal(screenDelete(base))).details).toMatchObject({ reason: "published" });
    // Published again, the screen's delete goes through.
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await screenDelete(base);
  });

  it("from the screen: a version a person still runs is named as running", async () => {
    const base = await phase("Base");
    const other = await phase("Other");
    const id = await create(admin, PROGRAM, {
      title: "Ben's block",
      kind: "client",
      layout: { ...twoWeeks(bank), phases: [{ phase: base, from: 1, to: 2 }] },
    });
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    const ben = await createCustomer(admin, `ben${n}`);
    await run(
      "x.programs.assign",
      { programId: id, personId: ben.personId, startDate: "2099-03-02" },
      staff(admin),
    );
    await run(
      "record.update",
      {
        object: PROGRAM,
        id,
        values: { layout: { ...twoWeeks(bank), phases: [{ phase: other, from: 1, to: 2 }] } },
      },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    const refused = await refusal(screenDelete(base));
    expect(refused.message).toBe(
      "Classes or people still run an earlier version of Ben's block: delete the phase when it ends.",
    );
    expect(refused.details).toMatchObject({
      reason: "published",
      publishAgain: [],
      running: [{ programId: id }],
    });
  });

  it("a restored version that names a deleted phase names its replacement, following each", async () => {
    const base = await phase("Base");
    const build = await phase("Build");
    const id = await program("Handstands", base);
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    // Moved to Build and published again, Base is history: the screen deletes it with Build.
    await run(
      "record.update",
      { object: PROGRAM, id, values: { layout: inPhase(build) } },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await screenDelete(base, build);
    expect(await phaseInVersion(id, 1)).toBe(base);
    // Version 1 names the deleted phase: restored, it names its replacement.
    const restored = await run<{ replaced: unknown[] }>(
      "record.restoreVersion",
      { object: PROGRAM, id, version: 1 },
      staff(admin),
    );
    expect(restored.replaced).toEqual([
      { field: "layout", path: ["phases", 0, "phase"], from: base, to: build },
    ]);
    expect(await phaseOf(id)).toBe(build);
    // Build replaced in its turn by Peak: version 1 follows both.
    const peak = await phase("Peak");
    await run(
      "record.update",
      { object: PROGRAM, id, values: { layout: inPhase(peak) } },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await screenDelete(build, peak);
    await run("record.restoreVersion", { object: PROGRAM, id, version: 1 }, staff(admin));
    expect(await phaseOf(id)).toBe(peak);
  });

  it("deleted with no replacement, a restored version that names it is refused, as before", async () => {
    const test = await phase("Test");
    const id = await program("Testing week", test);
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await run(
      "record.update",
      { object: PROGRAM, id, values: { layout: classWeeks() } },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await del(test);
    const refused = await refusal(
      run("record.restoreVersion", { object: PROGRAM, id, version: 1 }, staff(admin)),
    );
    expect(refused.message).toBe(`layout.phases.0.phase: no live programs.phase with id ${test}`);
  });

  it("is refused while a live assignment runs a published version that names it, whatever is current", async () => {
    const base = await phase("Base");
    const other = await phase("Other");
    const classType = await create(admin, CLASSTYPE, { name: `Phased ${n}`, order: 9 });
    const draft = await program("Queued term", base);
    // Queued to start in a later week, it runs version 1 (the one published).
    const queued = await run<{ assignmentId: string; programId: string }>(
      "x.programs.classNext",
      { classTypeId: classType, startDate: "2099-01-05", programId: draft },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id: queued.programId }, staff(admin));
    await run("x.programs.classRefresh", { programId: queued.programId }, staff(admin));
    // Version 2, current, names another phase: the queued class still runs version 1.
    await run(
      "record.update",
      { object: PROGRAM, id: queued.programId, values: { layout: inPhase(other) } },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id: queued.programId }, staff(admin));
    // The program it was queued from, when classNext made a copy for the class, holds it no longer.
    if (queued.programId !== draft) {
      await run("record.delete", { object: PROGRAM, id: draft }, staff(admin));
    }
    const refused = await refusal(del(base));
    expect(refused.message).toMatch(
      /^This phase is in use by 1 program: .+\. Replace it there first\.$/,
    );
    expect((refused.details as { usedBy: { id: string }[] }).usedBy.map((u) => u.id)).toEqual([
      queued.programId,
    ]);
    // Taken out of the queue, version 1 is history.
    await run("x.programs.classUnqueue", { assignmentId: queued.assignmentId }, staff(admin));
    await del(base);
  });

  it("is refused while a person's program runs that version, and not once it has ended", async () => {
    const base = await phase("Base");
    const other = await phase("Other");
    const id = await create(admin, PROGRAM, {
      title: "Ada's block",
      kind: "client",
      layout: { ...twoWeeks(bank), phases: [{ phase: base, from: 1, to: 2 }] },
    });
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    const ada = await createCustomer(admin, `ada${n}`);
    const assigned = await run<{ assignmentId: string }>(
      "x.programs.assign",
      { programId: id, personId: ada.personId, startDate: "2099-02-02" },
      staff(admin),
    );
    await run(
      "record.update",
      {
        object: PROGRAM,
        id,
        values: { layout: { ...twoWeeks(bank), phases: [{ phase: other, from: 1, to: 2 }] } },
      },
      staff(admin),
    );
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    expect((await refusal(del(base))).message).toBe(
      "This phase is in use by 1 program: Ada's block. Replace it there first.",
    );
    await run(
      "record.update",
      { object: "programs.assignment", id: assigned.assignmentId, values: { state: "ended" } },
      staff(admin),
    );
    await del(base);
  });

  it("a program back from the Trash names its deleted phase's replacement, or is refused with none", async () => {
    // The finding: a program in the Trash holds nothing, so its phase could be deleted, and the
    // program came back naming a phase in the Trash.
    const base = await phase("Base");
    const build = await phase("Build");
    const id = await program("Trashed term", base);
    await run("record.delete", { object: PROGRAM, id }, staff(admin));
    await screenDelete(base, build);
    await run("record.restore", { object: PROGRAM, id }, staff(admin));
    expect(await phaseOf(id)).toBe(build);
    // Deleted with no replacement: the program stays in the Trash, and says why.
    const test = await phase("Test");
    const other = await program("Trashed again", test);
    await run("record.delete", { object: PROGRAM, id: other }, staff(admin));
    await del(test);
    const refused = await refusal(
      run("record.restore", { object: PROGRAM, id: other }, staff(admin)),
    );
    expect(refused.message).toBe(`layout.phases.0.phase: no live programs.phase with id ${test}`);
  });

  it("a program back from the Trash is held back only by what refuses a delete, not an exercise deleted meanwhile", async () => {
    // The second review: the restore checked every ref, so an exercise put in the Trash while the
    // program was there kept it there too. A relation does not hold a restore; nor does this ref.
    const base = await phase("Base");
    const build = await phase("Build");
    const lunge = await create(admin, EXERCISE, { name: "Walking lunge", measure: "reps" });
    const layout = JSON.parse(
      JSON.stringify(inPhase(base)).replaceAll(JSON.stringify(bank.pike), JSON.stringify(lunge)),
    ) as Layout;
    const id = await create(admin, PROGRAM, { title: "Lunges term", kind: "class", layout });
    await run("record.delete", { object: PROGRAM, id }, staff(admin));
    await run("record.delete", { object: EXERCISE, id: lunge }, staff(admin));
    await screenDelete(base, build);
    await run("record.restore", { object: PROGRAM, id }, staff(admin));
    expect(await phaseOf(id)).toBe(build);
    const back = await run<{ values: { layout: Layout } }>(
      "record.get",
      { object: PROGRAM, id },
      staff(admin),
    );
    expect(JSON.stringify(back.values.layout)).toContain(JSON.stringify(lunge));
  });

  it("a program back from the Trash whose current published version names a phase in the Trash waits for the phase", async () => {
    // The second review: a program in the Trash holds nothing, so its phase could be deleted; the
    // restore mended the working copy, and the current version, never rewritten, named a phase in
    // the Trash. It is refused, naming the phase, until the phase is back first (ADR 1340).
    const base = await phase("Base");
    const build = await phase("Build");
    const { values } = await run<{ values: { name: string } }>(
      "record.get",
      { object: PHASE, id: base },
      staff(admin),
    );
    const id = await program("Published term", base);
    await run("record.publish", { object: PROGRAM, id }, staff(admin));
    await run("record.delete", { object: PROGRAM, id }, staff(admin));
    await screenDelete(base, build);
    const refused = await refusal(run("record.restore", { object: PROGRAM, id }, staff(admin)));
    expect(refused.code).toBe("invalid_input");
    expect(refused.message).toBe(
      `Its published version uses ${values.name}, which is in the Trash: restore it first`,
    );
    expect(refused.details).toMatchObject({
      reason: "published_names_trashed",
      inTrash: [{ object: PHASE, id: base, title: values.name }],
    });
    // Nothing was written: the program is still in the Trash, naming the phase it named.
    const row = await rawSql.first<{ deleted: boolean; layout: unknown }>(
      "SELECT deleted_at IS NOT NULL AS deleted, layout FROM x_programs_program WHERE id = ?",
      id,
    );
    expect(row?.deleted).toBe(true);
    expect(JSON.stringify(row?.layout)).toContain(JSON.stringify(base));
    // The phase back first, the program comes back naming it, as its version does.
    await run("record.restore", { object: PHASE, id: base }, staff(admin));
    await run("record.restore", { object: PROGRAM, id }, staff(admin));
    expect(await phaseOf(id)).toBe(base);
    expect(await phaseInVersion(id, 1)).toBe(base);
  });

  it("is not given a replacement by anyone but the pack's own tool", async () => {
    const base = await phase("Base");
    const build = await phase("Build");
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: PHASE, id: base, values: { replacedBy: build } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
  });
});
