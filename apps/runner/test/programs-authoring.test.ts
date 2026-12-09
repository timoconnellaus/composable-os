// Stage 41 in the real host (criterion 8): the assistant's draft uses only bank exercises and is
// never published without a person (its publish request waits for one, ADR 0480); and a program
// as data (ADR 0448, amended 2026-12-09): `x.programs.programSave` makes and changes one with
// every exercise found in the bank and its refs checked by the host, `x.programs.programGet`
// reads it back. This runner has no AI configured, so the draft reads the brief without a model:
// the model role is asked for and its refusal is the fallback (what never runs here is a real
// model reading a brief).
import { env } from "cloudflare:workers";
import type { ActingUser } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { ProgramData } from "../../../packs/programs/program-data.ts";
import { BANK, PROGRAM as DATA } from "../../../packs/programs/test/program.ts";
import { createAdmin, unique } from "./helpers.ts";
import {
  create,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  staff,
} from "./programs-fixture.ts";

let admin: ActingUser;
const bank: Record<string, string> = {};

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  for (const e of BANK)
    bank[e.name] = await create(admin, EXERCISE, { name: e.name, measure: e.measure });
}, 120_000);

const refsOf = (layout: unknown) => [
  ...new Set(JSON.stringify(layout).match(/rec_[A-Za-z0-9]{26}/g) ?? []),
];

describe("the assistant's draft (criterion 8)", () => {
  it("is a working copy built only from the bank, never published", async () => {
    const out = await run<{
      programId: string;
      weeks: number;
      sessions: number;
      published: boolean;
    }>(
      "x.programs.draft",
      { brief: "8 weeks of planche and pike work, 2 sessions a week" },
      staff(admin),
    );
    expect(out).toMatchObject({ weeks: 8, sessions: 16, published: false });
    const program = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: PROGRAM, id: out.programId },
      staff(admin),
    );
    expect(program.values.publishedVersion).toBeNull();
    const refs = refsOf(program.values.layout);
    expect(refs.length).toBeGreaterThan(0);
    for (const id of refs) expect(Object.values(bank)).toContain(id);
    const versions = await env.DB.prepare(
      "SELECT count(*) AS n FROM core_publish_version WHERE record_id = ?",
    )
      .bind(out.programId)
      .first<{ n: number }>();
    expect(versions?.n).toBe(0);
    // Asked by the assistant: it drafts, and asks for what it drafted to be published. The
    // request waits for a person (criterion 12, ADR 0480), who approves it.
    const assistant = staff(admin, {
      actor: "assistant",
      origin: { surface: "assistant", sessionId: unique("ath") },
    });
    const byAssistant = await run<{ programId: string }>(
      "x.programs.draft",
      { brief: "a month of hollow holds" },
      assistant,
    );
    const asked = await refusal(
      run("record.publish", { object: PROGRAM, id: byAssistant.programId }, assistant),
    );
    expect(asked.code).toBe("pending_approval");
    const actionId = (asked.details as { actionId: string }).actionId;
    const waiting = await env.DB.prepare(
      "SELECT count(*) AS n FROM core_publish_version WHERE record_id = ?",
    )
      .bind(byAssistant.programId)
      .first<{ n: number }>();
    expect(waiting?.n).toBe(0);
    await run("approval.approve", { actionIds: [actionId] }, staff(admin));
    const live = await run<{ version: number; requestedVia: string | null }>(
      "record.version",
      { object: PROGRAM, id: byAssistant.programId },
      staff(admin),
    );
    expect(live).toMatchObject({ version: 1, requestedVia: "assistant", publishedBy: admin.id });
  });
});

describe("a program as data (criterion 8)", () => {
  type Out = {
    programId: string | null;
    outcome: string;
    sessions: number;
    items: number;
    published: boolean;
    problems: { path: string; message: string }[];
  };
  const byKey = async (key: string) =>
    (
      await env.DB.prepare(
        "SELECT count(*) AS n FROM x_programs_program WHERE import_key = ? AND deleted_at IS NULL",
      )
        .bind(key)
        .first<{ n: number }>()
    )?.n;

  it("saves a whole program with its exercises found in the bank, and reads it back as data", async () => {
    const out = await run<Out>("x.programs.programSave", { program: DATA }, staff(admin));
    expect(out).toMatchObject({
      outcome: "created",
      sessions: 2,
      items: 6,
      published: false,
      problems: [],
    });
    const program = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: PROGRAM, id: out.programId },
      staff(admin),
    );
    expect(program.values.publishedVersion).toBeNull();
    for (const id of refsOf(program.values.layout)) expect(Object.values(bank)).toContain(id);
    const read = await run<{ program: ProgramData; exercises: { id: string; name: string }[] }>(
      "x.programs.programGet",
      { programId: out.programId },
      staff(admin),
    );
    const block = read.program.weeks[0]?.sessions[0]?.blocks[0];
    expect(block?.roundsText).toBe("Approx 4-7 rounds");
    expect(block?.items[0]?.levels?.map((l) => [l.level, l.mode ?? null])).toEqual([
      [1, "together"],
      [3, "alternatives"],
      [5, null],
    ]);
    expect(read.program.weeks[0]?.sessions[0]?.blocks[1]?.items.map((i) => i.label)).toEqual([
      "B1",
      "B3",
      "B4",
    ]);
    expect(read.exercises).toContainEqual({ id: bank["Ring rows"], name: "Ring rows" });
    // Saved back as read: nothing changes.
    const same = await run<Out>(
      "x.programs.programSave",
      { program: read.program, programId: out.programId },
      staff(admin),
    );
    expect(same.outcome).toBe("unchanged");
  });

  it("names an exercise the bank does not have, and writes nothing", async () => {
    const bad = JSON.parse(JSON.stringify(DATA)) as ProgramData;
    const b1 = bad.weeks[0]?.sessions[0]?.blocks[1]?.items[0]?.exercises?.[0];
    if (!b1) throw new Error("B1");
    b1.exercise = "Wrist circles";
    const key = unique("bad");
    const dry = await run<Out>(
      "x.programs.programSave",
      { program: bad, key, dryRun: true },
      staff(admin),
    );
    expect(dry.outcome).toBe("invalid");
    expect(dry.problems.map((p) => p.path)).toEqual([
      "weeks.0.sessions.0.blocks.1.items.0.exercises.0.exercise",
    ]);
    const refused = await refusal(
      run("x.programs.programSave", { program: bad, key }, staff(admin)),
    );
    expect(refused.message).toContain("Wrist circles");
    expect(await byKey(key)).toBe(0);
  });

  it("with a key makes one program, however often it runs; an edit since is kept", async () => {
    const key = unique("strength");
    const dry = await run<Out>(
      "x.programs.programSave",
      { program: DATA, key, dryRun: true },
      staff(admin),
    );
    expect(dry).toMatchObject({ programId: null, outcome: "created", problems: [] });
    expect(await byKey(key)).toBe(0);
    const first = await run<Out>("x.programs.programSave", { program: DATA, key }, staff(admin));
    expect(first.outcome).toBe("created");
    const again = await run<Out>("x.programs.programSave", { program: DATA, key }, staff(admin));
    expect(again).toMatchObject({ programId: first.programId, outcome: "unchanged" });
    const thursday = JSON.parse(JSON.stringify(DATA)) as ProgramData;
    const second = thursday.weeks[0]?.sessions[1];
    if (second) second.day = 5;
    const changed = await run<Out>(
      "x.programs.programSave",
      { program: thursday, key },
      staff(admin),
    );
    expect(changed).toMatchObject({ programId: first.programId, outcome: "updated" });
    expect(await byKey(key)).toBe(1);
    // A coach edits the working copy: saving under the key leaves it as the coach left it.
    await run(
      "record.update",
      { object: PROGRAM, id: first.programId, values: { title: "The coach's title" } },
      staff(admin),
    );
    const kept = await run<Out>("x.programs.programSave", { program: DATA, key }, staff(admin));
    expect(kept).toMatchObject({ programId: first.programId, outcome: "conflict" });
    const program = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: PROGRAM, id: first.programId },
      staff(admin),
    );
    expect(program.values.title).toBe("The coach's title");
    expect(await byKey(key)).toBe(1);
  });
});
