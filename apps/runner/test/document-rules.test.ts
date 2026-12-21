// Rules on a document's content, checked by the host (ADR 1340), on the real host with the
// Programs pack as shipped: a class program's weekday and load are refused on every write
// (issue #907), an empty block at publish only, and neither by a pack's code in the write path.
import type { ActingUser } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  create,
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
