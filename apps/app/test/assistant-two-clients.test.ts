// Two clients on one web process (stage 72 step 7, criterion 10; ADR 1313): one client's thread,
// its running turn's events and its connected apps' grants cannot be read from the other's. The
// clients are the file's schema (the deployment's own, as a single-client host serves it) and a
// second schema built beside it, whose environment is made as a many-client host makes a client's
// (`buildClientEnvironment`): its own database handle, and the process's threads kept apart by
// its scope (`keepScopedApart`). Both share the one hub the process holds.

import type { Principal } from "@composable-os/auth";
import { oauthStore, resolveActingUser } from "@composable-os/core";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { createPostgresCrmDb } from "@composable-os/db/postgres";
import { hyperdriveConnection } from "@composable-os/db/postgres-fleet";
import type { ClientId } from "@composable-os/db/registry";
import { env } from "@composable-os/db/testing/env";
import { buildSchema, dropBuiltSchema } from "@composable-os/db/testing/postgres-baseline";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// The builder of a client's environment is the directory's own (not in the package's exports);
// a test makes one as the directory would.
import { buildClientEnvironment } from "../../../packages/db/src/client-environment-build.ts";
import type { AssistantHttpEnv } from "../src/server/assistant/http.ts";
import { tryThreadLock } from "../src/server/assistant/lock.ts";
import { openWindow, threadState, turn } from "./assistant-helpers.ts";

const appEnv = env as unknown as AssistantHttpEnv;
const url = (env as unknown as { HYPERDRIVE: { connectionString: string } }).HYPERDRIVE
  .connectionString;
const B_SCHEMA = `c_twob_${crypto.getRandomValues(new Uint32Array(1))[0]}`;
const B = "gym-b" as ClientId;

let dbB: CrmDb;
let envB: AssistantHttpEnv;

beforeAll(async () => {
  await buildSchema(url, B_SCHEMA);
  dbB = createPostgresCrmDb({
    connection: hyperdriveConnection(
      (env as unknown as { HYPERDRIVE: Parameters<typeof hyperdriveConnection>[0] }).HYPERDRIVE,
    ),
    schema: B_SCHEMA,
  });
  envB = buildClientEnvironment(env as never, {
    client: {
      id: B,
      environment: "live",
      status: "active",
      tier: "standard",
      repository: null,
      locationHint: null,
      schemaVersion: null,
      secretGeneration: "b2".repeat(16),
      imported: false,
    },
    settings: {},
    database: dbB,
  }) as unknown as AssistantHttpEnv;
}, 120_000);

afterAll(async () => {
  await dropBuiltSchema(url, B_SCHEMA);
});

const principal: Principal = {
  userId: `two-${Date.now()}`,
  email: `two-${Date.now()}@example.com`,
  name: "Pat Both",
  roles: [],
};

/** Every row of a thread table in `db`'s schema, as text. */
async function rowsOf(db: CrmDb, table: string): Promise<string> {
  const rows = await db.query
    .selectFrom(table as "core_assistant_turn")
    .selectAll()
    .execute();
  return JSON.stringify(rows);
}

describe("two clients' assistants on one process (stage 72 criterion 10)", () => {
  it("keeps each client's thread, events and locks in its own schema and scope", async () => {
    // The same person signs in to both businesses.
    const userA = await resolveActingUser(appEnv.DB, principal);
    await resolveActingUser(dbB, principal);
    // A window on B's thread, on the same process, while A's turn runs.
    const windowB = await openWindow(principal, { on: envB });
    await windowB.next((f) => f.type === "state");
    const events = await turn(principal, { text: "Remember the code word is heliotrope" });
    expect(events.at(-1)?.type).toBe("turn-end");

    // A's thread has the turn; B's has nothing, and its window heard none of A's events.
    expect(JSON.stringify((await threadState(principal)).items)).toContain("heliotrope");
    const stateB = await openWindow(principal, { on: envB });
    const replaced = await stateB.next((f) => f.type === "state");
    expect(replaced.type === "state" && replaced.state.items).toEqual([]);
    expect(windowB.frames.filter((f) => f.type === "event")).toEqual([]);
    for (const table of [
      "core_assistant_message",
      "core_assistant_turn",
      "core_assistant_meta",
      "core_assistant_turn_event",
    ]) {
      expect(await rowsOf(dbB, table), table).toBe("[]");
    }
    const a = await appEnv.DB.query
      .selectFrom("core_assistant_message")
      .select("parts")
      .where("user_id", "=", userA.id)
      .execute();
    expect(JSON.stringify(a.map((r) => jsonColumn(r.parts)))).toContain("heliotrope");

    // The thread's lock is named for its schema: A's held does not hold B's.
    const lockA = await tryThreadLock(appEnv.DB, `assistant:${userA.id}`);
    const lockB = await tryThreadLock(dbB, `assistant:${userA.id}`);
    expect(lockA).not.toBeNull();
    expect(lockB).not.toBeNull();
    await lockA?.release();
    await lockB?.release();

    // B's environment reaches the process's threads under its own scope only.
    const hubB = envB.ASSISTANT as NonNullable<AssistantHttpEnv["ASSISTANT"]>;
    expect(() => hubB.entry("single", userA.id)).toThrow(/own client's scope/);
    expect(() => hubB.notice("x single u f {}")).toThrow(/whole process/);
    windowB.close();
    stateB.close();
  });

  it("keeps each client's connected apps' grants in its own schema", async () => {
    await oauthStore(appEnv.DB).put("grant:user-1:g1", JSON.stringify({ scope: ["mcp"] }));
    expect(await oauthStore(appEnv.DB).get("grant:user-1:g1")).not.toBeNull();
    expect(await oauthStore(dbB).get("grant:user-1:g1")).toBeNull();
    expect((await oauthStore(dbB).list({ prefix: "grant:" })).keys).toEqual([]);
  });
});
