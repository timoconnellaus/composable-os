// Erase and a client's export reach the assistant's rows on the Node host (stage 72 step 7,
// criterion 8; ADRs 0320 and 1313): the thread (core_assistant_message, _turn, _meta,
// _turn_event), the builder's chat (core_build_message, _turn, _notice) and an agent's working
// rows (core_agent_job_work, _message). An erase leaves the person's name and id in none of them;
// an export carries every one of these tables with its rows.

import type { Principal } from "@composable-os/auth";
import { invokeByName, resolveActingUser } from "@composable-os/core";
import { exportSchemaPart, type SchemaExportCursor } from "@composable-os/db/postgres-transfer";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { runOperation } from "../src/server/operations.ts";
import { turn } from "./assistant-helpers.ts";
import { rawSql } from "./database.ts";

const db = env.DB;

/** The tables stage 72 added to a client's schema (migrations 1780 to 1782). */
const THREAD_TABLES = [
  "core_assistant_message",
  "core_assistant_turn",
  "core_assistant_meta",
  "core_assistant_turn_event",
  "core_build_message",
  "core_build_turn",
  "core_build_notice",
  "core_agent_job_work",
  "core_agent_job_message",
] as const;

let n = 0;
async function member(role: "member" | "admin" = "member") {
  n += 1;
  const principal: Principal = {
    userId: `erase-${Date.now()}-${n}`,
    email: `erase-${Date.now()}-${n}@example.com`,
    name: `Erase tester ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  await rawSql.run("UPDATE core_user SET role = ? WHERE id = ?", role, user.id);
  return { principal, user: { ...user, role } };
}

const human = (user: Awaited<ReturnType<typeof member>>["user"]) => ({
  actor: "human" as const,
  user,
  origin: { surface: "ui" as const },
  db,
});

/** Every row of `table` as text, to look for what an erase must have taken out. */
async function tableText(table: string): Promise<string> {
  const rows = await rawSql.all<{ row: string }>(`SELECT to_jsonb(t)::text AS row FROM ${table} t`);
  return rows.map((r) => r.row).join("\n");
}

describe("erase reaches the assistant's rows (stage 72 criterion 8)", () => {
  it("leaves the person in no row of the thread, the builder's chat or an agent", async () => {
    const owner = await member("admin");
    const family = `Eraseme${Date.now()}`;
    const person = (await invokeByName(
      "person.create",
      { givenName: "Zelda", familyName: family },
      human(owner.user),
    )) as { id: string };
    const name = `Zelda ${family}`;
    // A turn about her: the thread's messages and its turn, indexed under her id.
    await turn(owner.principal, {
      text: "Summarise this person",
      context: { path: `/people/${person.id}`, record: { object: "person", id: person.id } },
    });
    const userId = owner.user.id;
    // What a thread keeps besides its messages: a turn's error, a running turn's events and
    // compaction's note.
    await rawSql.run(
      "UPDATE core_assistant_turn SET error = ? WHERE user_id = ?",
      `Could not reach ${name}`,
      userId,
    );
    await rawSql.run(
      "INSERT INTO core_assistant_turn_event (user_id, turn, seq, event) VALUES (?, 999, 1, ?)",
      userId,
      JSON.stringify({ type: "text", delta: `About ${name}`, seq: 1 }),
    );
    await rawSql.run(
      "INSERT INTO core_assistant_meta (user_id, key, value) VALUES (?, 'compaction_note', ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value",
      userId,
      `They talked about ${name} (${person.id}).`,
    );
    // The builder's chat: a message, and a turn that pointed at her and failed naming her.
    await rawSql.run(
      "INSERT INTO core_build_message (seq, turn, role, via, parts, created_at) VALUES (900001, 900001, 'user', 'text', ?, now())",
      JSON.stringify([{ type: "text", text: `Add a field for ${name}` }]),
    );
    await rawSql.run(
      "INSERT INTO core_build_turn (turn, status, error, by_user, by_name, pointed, checklist, started_at) VALUES (900001, 'error', ?, ?, 'Owner', ?, ?, now())",
      `Could not add it for ${name}`,
      userId,
      JSON.stringify([{ object: "person", id: person.id, label: name }]),
      JSON.stringify([{ text: `Field on ${name}`, done: false }]),
    );
    await rawSql.run(
      "INSERT INTO core_build_notice (month, said_at) VALUES ('2026-12', now()) ON CONFLICT DO NOTHING",
    );
    // Two agents: one still queued with its conversation, one finished with changes waiting.
    const start = async (title: string) =>
      (
        (await invokeByName(
          "agent.start",
          {
            title,
            brief: `Find out where ${name} works now.`,
            records: [{ object: "person", id: person.id }],
            profile: "researcher",
          },
          human(owner.user),
        )) as { jobId: string }
      ).jobId;
    const queued = await start(`About ${name}`);
    const reviewing = await start(`More on ${name}`);
    const spec = (id: string) =>
      JSON.stringify({
        id,
        userId,
        title: `About ${name}`,
        brief: `Find out where ${name} works now.`,
        records: [{ object: "person", id: person.id }],
      });
    for (const [id, phase] of [
      [queued, "running"],
      [reviewing, "reviewing"],
    ] as const) {
      await rawSql.run(
        "INSERT INTO core_agent_job_work (job_id, phase, spec, usage, grant_usage, updated_at) VALUES (?, ?, ?, '{}', '{}', now()) ON CONFLICT (job_id) DO UPDATE SET phase = excluded.phase, spec = excluded.spec",
        id,
        phase,
        spec(id),
      );
    }
    await rawSql.run(
      "INSERT INTO core_agent_job_message (job_id, seq, message) VALUES (?, 1, ?) ON CONFLICT DO NOTHING",
      queued,
      JSON.stringify({ role: "user", content: `Look up ${name} (${person.id})` }),
    );
    await rawSql.run("UPDATE core_agent_job SET state = 'done' WHERE id = ?", reviewing);
    await rawSql.run("UPDATE core_agent_job SET state = 'queued' WHERE id = ?", queued);

    for (const table of THREAD_TABLES) {
      if (table === "core_build_notice") continue;
      expect(await tableText(table), table).toContain(family);
    }

    const erased = await runOperation(env as never, owner.principal, {
      name: "person.erase",
      input: { id: person.id },
    });
    expect(erased).toMatchObject({ ok: true, data: { conversationsScrubbed: 1 } });

    for (const table of THREAD_TABLES) {
      const text = await tableText(table);
      expect(text, table).not.toContain(family);
      expect(text, table).not.toContain(person.id);
    }
  });
});

describe("a client's export carries the assistant's rows (stage 72 criterion 8)", () => {
  it("has every table stage 72 added, with its rows", async () => {
    // The erase case above left rows in each (it runs first in this file); one more of each kind
    // that has none yet makes the case stand alone.
    const owner = await member();
    await turn(owner.principal, { text: "Hello" });
    await rawSql.run(
      'INSERT INTO core_assistant_turn_event (user_id, turn, seq, event) VALUES (?, 998, 1, \'{"type":"text","delta":"hi","seq":1}\') ON CONFLICT DO NOTHING',
      owner.user.id,
    );
    await rawSql.run(
      "INSERT INTO core_build_notice (month, said_at) VALUES ('2026-11', now()) ON CONFLICT DO NOTHING",
    );
    const expected: Record<string, number> = {};
    for (const table of THREAD_TABLES) {
      const row = await rawSql.first<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expected[table] = Number(row?.n ?? 0);
    }
    let cursor: SchemaExportCursor | null = null;
    const exported = new Map<string, string[]>();
    let counts: Record<string, number> | undefined;
    do {
      const { part, next } = await exportSchemaPart(db, cursor);
      for (const { table, rows } of part.tables) {
        exported.set(table, [...(exported.get(table) ?? []), rows]);
      }
      counts = part.counts ?? counts;
      cursor = next;
    } while (cursor);
    for (const table of THREAD_TABLES) {
      expect(expected[table], table).toBeGreaterThan(0);
      expect(counts?.[table], table).toBe(expected[table]);
      const rows = (exported.get(table) ?? []).flatMap((text) => JSON.parse(text) as unknown[]);
      expect(rows.length, table).toBe(expected[table]);
    }
  });
});
