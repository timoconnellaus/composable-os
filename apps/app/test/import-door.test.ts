// The import door's own rules (ADR 0470, amended 2026-11-24), on a domain pack's records: what
// `record.import` writes starts no automation and sends no message, and erasing a person reaches
// what the door kept of them (`core_import_key`). Programs' past training (a session done before,
// with no assignment, and its sets, `source: import`) is the example: the shape the pack keeps
// for it. These were proved through `cos programs import` until that command was removed (ADR
// 0448, amended 2026-12-09); the door's rules did not change, so they are proved on the door here.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type AutomationDefinition,
  applyPlan,
  type InvocationContext,
  invoke,
  matchNotificationRoutes,
  memoryEventSink,
  planReconcile,
  type RecordEventMessage,
  recordTriggerSource,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import bookings from "../../../packs/bookings/index.ts";
import programs from "../../../packs/programs/index.ts";
import { boundTestEnv } from "./bound-env.ts";
import { signUp, unique } from "./mcp-helpers.ts";

const hostEnv = boundTestEnv(env);
const db = createCrmDb(env.DB);
const EXERCISE = "programs.exercise";
const SESSION = "programs.session";
const LOG = "programs.log";

let admin: ActingUser;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  ...extra,
});
const tag = unique("door")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");
const person: Record<string, string> = {};
const session: Record<string, string> = {};
let exercise: string;

/** A past session and one set of it, for `who`, through the door. */
async function importTraining(who: string, events = memoryEventSink()) {
  const sessions = await invoke(
    "record.import",
    {
      object: SESSION,
      records: [
        {
          key: `${person[who]}|2025-03-03|Pull day ${tag}`,
          values: {
            name: `Pull day ${tag}`,
            person: person[who],
            date: "2025-03-03",
            state: "done",
            source: "import",
          },
        },
      ],
    },
    staff({ events }),
  );
  const id = sessions.results[0]?.id as string;
  session[who] = id;
  await invoke(
    "record.import",
    {
      object: LOG,
      records: [
        {
          key: `${person[who]}|2025-03-03|Pull day ${tag}|A1|${exercise}|1`,
          values: {
            label: "A1 set 1",
            person: person[who],
            session: id,
            exercise,
            setNumber: 1,
            date: "2025-03-03",
            actualReps: 5,
            note: "last one slow",
            source: "import",
          },
        },
      ],
    },
    staff({ events }),
  );
  return events;
}

beforeAll(async () => {
  const user = await signUp(hostEnv as never, "admin");
  admin = { id: user.id, email: user.email, name: "Admin", role: "admin" };
  // Bookings first: Programs requires it (stage 78, ADR 0980).
  for (const m of [bookings, programs]) {
    const plan = await planReconcile(db.query, toManifest(m), { now: new Date().toISOString() });
    await applyPlan((statements) => db.batch(statements), plan);
    await refreshSchemaRegistry(db.query);
  }
  for (const who of ["ana", "ben"]) {
    person[who] = (
      await invoke(
        "person.create",
        { givenName: who, emails: [{ email: `${who}-${tag}@members.test` }] },
        staff(),
      )
    ).id;
  }
  exercise = (
    await invoke(
      "record.create",
      { object: EXERCISE, values: { name: `Pull up ${tag}`, measure: "reps" } },
      staff(),
    )
  ).id;
}, 120_000);

describe("the import door on a pack's records", () => {
  it("what it brings in starts no automation and sends no message", async () => {
    const events = await importTraining("ana");
    const imported = events.messages.filter((m): m is RecordEventMessage => m.kind === "record");
    expect(imported.length).toBeGreaterThan(0);
    expect(imported.every((m) => m.origin.imported === true && m.origin.bulk)).toBe(true);
    // Even an automation that takes bulk changes, and a notification route, are not started.
    const onLog = {
      id: "gym.onSet",
      extensionId: "gym",
      key: "onSet",
      commit: "c",
      spec: {
        label: "On a set",
        description: "x",
        steps: [{ name: "x" }],
        trigger: { type: "record", object: LOG, on: ["created"], includeBulk: true },
      },
    } as unknown as AutomationDefinition;
    const route = {
      id: "nrt_set",
      label: "A set",
      object: LOG,
      event: "created" as const,
      channel: "#gym",
      enabled: true,
    };
    expect(imported.flatMap((m) => recordTriggerSource.match(m, [onLog]))).toEqual([]);
    expect(imported.flatMap((m) => matchNotificationRoutes(m, [route]))).toEqual([]);
    // The same set written by a person in the admin starts both.
    const live = memoryEventSink();
    await invoke(
      "record.create",
      {
        object: LOG,
        values: {
          label: "A1 set 2",
          person: person.ana,
          session: session.ana,
          exercise,
          setNumber: 2,
          date: "2025-03-03",
          actualReps: 4,
        },
      },
      staff({ events: live }),
    );
    const made = live.messages.filter((m): m is RecordEventMessage => m.kind === "record");
    expect(made.flatMap((m) => recordTriggerSource.match(m, [onLog]))).toHaveLength(1);
    expect(made.flatMap((m) => matchNotificationRoutes(m, [route]))).toHaveLength(1);
  });

  it("erasing a person takes their imported training out of what the door kept", async () => {
    await importTraining("ben");
    const mentions = async (id: string) =>
      (
        await env.DB.prepare(
          "SELECT count(*) AS n FROM core_import_key WHERE instr(lower(import_key), lower(?1)) > 0 OR instr(lower(written), lower(?1)) > 0",
        )
          .bind(id)
          .first<{ n: number }>()
      )?.n ?? 0;
    expect(await mentions(person.ana as string)).toBeGreaterThan(0);
    await invoke("person.erase", { id: person.ana as string }, staff());
    expect(await mentions(person.ana as string)).toBe(0);
    // Ben's are kept.
    expect(await mentions(person.ben as string)).toBe(2);
  });
});
