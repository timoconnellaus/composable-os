// What reading the assistant's thread costs the database (stage 72 step 3): the statements a read
// of a long thread's window runs, against the real rows in Postgres. Postgres reports no rows read
// per statement, so the test holds the path to a number of statements and to reading only the
// window's turns, not every turn the thread ever had.
import type { Principal } from "@composable-os/auth";
import { resolveActingUser } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { type AssistantEnv, assistantThread } from "../src/server/assistant/thread.ts";
import { meterDatabase, rawSql } from "./database.ts";

const appEnv = env as unknown as AssistantEnv;
const db = env.DB;

let n = 0;
async function member() {
  n += 1;
  const principal: Principal = {
    userId: `auth-costs-${Date.now()}-${n}`,
    email: `costs-${Date.now()}-${n}@example.com`,
    name: `Costs tester ${n}`,
    roles: [],
  };
  return resolveActingUser(db, principal);
}

describe("the assistant thread's storage costs", () => {
  it("reads a window of a long thread without reading every turn it ever had", async () => {
    const user = await member();
    const TURNS = 1_500;
    // A year of use: a question and an answer a turn, the odd failed turn among the oldest.
    await rawSql.run(
      `INSERT INTO core_assistant_message (user_id, seq, turn, role, via, parts, search_text, created_at)
       SELECT ?, s.seq, (s.seq + 1) / 2, CASE WHEN s.seq % 2 = 1 THEN 'user' ELSE 'assistant' END,
              'text', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Message ' || s.seq)),
              'Message ' || s.seq, timestamptz '2026-01-01' + s.seq * interval '1 minute'
       FROM generate_series(1, ?) AS s(seq)`,
      user.id,
      TURNS * 2,
    );
    await rawSql.run(
      `INSERT INTO core_assistant_turn (user_id, turn, status, error, started_at, finished_at)
       SELECT ?, t, CASE WHEN t % 100 = 0 AND t < ? THEN 'error' ELSE 'done' END,
              CASE WHEN t % 100 = 0 AND t < ? THEN 'The model failed' END,
              timestamptz '2026-01-01' + t * interval '2 minutes',
              timestamptz '2026-01-01' + t * interval '2 minutes'
       FROM generate_series(1, ?) AS t`,
      user.id,
      TURNS / 2,
      TURNS / 2,
      TURNS,
    );
    await rawSql.run(
      "INSERT INTO core_assistant_meta (user_id, key, value) VALUES (?, 'last_seen_seq', ?)",
      user.id,
      String(TURNS * 2),
    );
    const meter = meterDatabase();
    const thread = assistantThread({ ...appEnv, DB: meter.db }, user.id);
    meter.reset();
    const state = await thread.threadState();
    // The newest 200 messages are 100 turns, and none of the failed turns is among them.
    expect(state.items.filter((i) => i.kind === "error")).toEqual([]);
    expect(state.items).toHaveLength(200);
    expect(state.hasEarlier).toBe(true);
    expect(state.unread).toBe(0);
    // The window, its first message's turn, the window's failed turns, a running turn, the earlier
    // check, the maxima and the keys: a fixed handful, whatever the thread's length.
    expect(meter.statements).toBeLessThanOrEqual(12);
    const turns = meter.log.filter((s) => /core_assistant_turn\b/.test(s.sql));
    // Each read of the turns is bounded: by the window's first turn, or by status.
    for (const read of turns) expect(read.sql).toMatch(/"turn" >=|"status" =/);
  });
});
