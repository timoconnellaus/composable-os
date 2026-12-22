// Announcing in the transaction (stage 74 step 1, ADR 1310 decisions 16 and 37): a write sends a
// `cos_live` notice per live topic it changed, in its own batch, naming the client's scope and the
// topic and nothing else. A refused write, a read, a simulated call and a rolled-back batch send
// nothing. The cost of the NOTIFY is measured here (criterion 10).
import { createNotices, type Notices, notifyStatement } from "@composable-os/db/notices";
import { env } from "@composable-os/db/testing/env";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  createTestSimulation,
  invoke,
  jobsEventSink,
  LIVE_CHANNEL,
  liveNoticePayload,
  liveNoticeStatements,
  readLiveNotice,
} from "../src/index.ts";
import { db } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const PACK = extId("ln");
const SESSION = `${PACK}.session`;
const NOTE = `${PACK}.note`;

const MANIFEST = manifest(PACK, {
  objects: {
    session: {
      label: "Session",
      plural: "Sessions",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person" },
      },
      live: ["person"],
    },
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person" },
      },
    },
  } as never,
});

let admin: ActingUser;
let viewer: ActingUser;
let ada: string;
let bea: string;
let notices: Notices;
/** Every notice heard on the channel, in order. */
const heard: string[] = [];

/** Waits until nothing more has been heard for a moment (notices arrive after the commit). */
async function settle(): Promise<void> {
  let last = -1;
  while (last !== heard.length) {
    last = heard.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

/** What `run` made the channel hear, for `scope`. */
async function noticesOf(scope: string, run: () => Promise<unknown>): Promise<string[]> {
  await settle();
  const from = heard.length;
  await run().catch(() => {});
  await settle();
  return heard
    .slice(from)
    .map((payload) => readLiveNotice(payload))
    .filter((notice) => notice?.scope === scope)
    .map((notice) => notice?.topic as string);
}

beforeAll(async () => {
  admin = await createUser("admin");
  viewer = await createUser("viewer");
  await reconcile(MANIFEST);
  ada = (await invoke("person.create", { givenName: "Ada" }, context(admin))).id;
  bea = (await invoke("person.create", { givenName: "Bea" }, context(admin))).id;
  notices = createNotices({ connectionString: env.HYPERDRIVE.connectionString });
  await notices.listen(LIVE_CHANNEL, (payload) => {
    heard.push(payload);
  });
});

afterAll(async () => {
  await notices.close();
});

describe("a live notice (stage 74)", () => {
  it("names the scope and an id-valued topic, and nothing else", () => {
    expect(liveNoticePayload("cli_1", "bookings.booking.class=rec_9")).toBe(
      "cli_1 bookings.booking.class=rec_9",
    );
    expect(readLiveNotice("cli_1~draft screen.device=dev_1")).toEqual({
      scope: "cli_1~draft",
      topic: "screen.device=dev_1",
    });
    expect(readLiveNotice("cli_1")).toBeNull();
    expect(readLiveNotice("cli_1 not a topic")).toBeNull();
    expect(() => liveNoticePayload("two words", "a.b=c")).toThrow();
    // One statement per distinct topic, and none for a malformed one.
    expect(liveNoticeStatements("s", ["a.b=1", "a.b=1", "a.b=2", "nope"])).toHaveLength(2);
  });
});

describe("a write's notices (stage 74 step 1)", () => {
  it("one per distinct topic it changed, before and after, sent when it commits", async () => {
    const scope = unique("scope");
    const events = jobsEventSink(scope);
    let id = "";
    const created = await noticesOf(scope, async () => {
      id = (
        await invoke(
          "record.create",
          { object: SESSION, values: { title: "Monday 6am, private", person: ada } },
          context(admin, { events }),
        )
      ).id;
    });
    expect(created).toEqual([`${SESSION}.person=${ada}`]);

    const moved = await noticesOf(scope, () =>
      invoke(
        "record.update",
        { object: SESSION, id, values: { person: bea, title: "Moved: a secret note" } },
        context(admin, { events }),
      ),
    );
    expect(moved.sort()).toEqual([`${SESSION}.person=${ada}`, `${SESSION}.person=${bea}`].sort());
  });

  it("carries no field's content, and only the client's own scope", async () => {
    const scope = unique("scope");
    const other = unique("other");
    const from = heard.length;
    await invoke(
      "record.create",
      { object: SESSION, values: { title: "Private: knee injury", person: ada } },
      context(admin, { events: jobsEventSink(scope) }),
    );
    await settle();
    const mine = heard.slice(from);
    expect(mine.length).toBeGreaterThan(0);
    for (const payload of mine) {
      expect(payload).not.toContain("knee");
      expect(payload).not.toContain("Private");
      expect(payload.startsWith(`${other} `)).toBe(false);
      expect(payload).toMatch(/^\S+ [a-z][\w.]*=[\w-]+$/);
    }
  });

  it("nothing for an object with no live field, a read, a refused write or a simulated call", async () => {
    const scope = unique("scope");
    const events = jobsEventSink(scope);
    expect(
      await noticesOf(scope, () =>
        invoke(
          "record.create",
          { object: NOTE, values: { title: "A note", person: ada } },
          context(admin, { events }),
        ),
      ),
    ).toEqual([]);
    expect(
      await noticesOf(scope, () =>
        invoke("record.list", { object: SESSION }, context(admin, { events })),
      ),
    ).toEqual([]);
    // A viewer may not write: refused before anything is sent.
    expect(
      await noticesOf(scope, () =>
        invoke(
          "record.create",
          { object: SESSION, values: { title: "No", person: ada } },
          context(viewer, { events }),
        ),
      ),
    ).toEqual([]);
    expect(
      await noticesOf(scope, () =>
        invoke(
          "record.create",
          { object: SESSION, values: { title: "Tried", person: ada } },
          context(admin, { events, simulate: createTestSimulation() }),
        ),
      ),
    ).toEqual([]);
  });

  it("nothing when its batch rolls back", async () => {
    const scope = unique("scope");
    const failing = await noticesOf(scope, () =>
      invoke(
        "record.create",
        { object: SESSION, values: { title: "Rolled back", person: ada } },
        context(admin, {
          events: jobsEventSink(scope),
          inBatch: () => [CompiledQuery.raw("SELECT 1 / 0")],
        }),
      ),
    );
    expect(failing).toEqual([]);
  });
});

describe("the cost of a write's NOTIFY (criterion 10)", () => {
  it("is measured against the same write without one", async () => {
    const rounds = 200;
    const table = `t_${unique("cost")}`;
    await db.query.executeQuery(
      CompiledQuery.raw(`CREATE TABLE ${table} (id int primary key, n int not null)`),
    );
    await db.query.executeQuery(CompiledQuery.raw(`INSERT INTO ${table} VALUES (1, 0)`));
    const update = () => CompiledQuery.raw(`UPDATE ${table} SET n = n + 1 WHERE id = 1`);
    const time = async (withNotice: boolean) => {
      const took: number[] = [];
      for (let i = 0; i < rounds; i++) {
        const statements = [update(), update()];
        if (withNotice) {
          statements.push(
            notifyStatement(LIVE_CHANNEL, liveNoticePayload("cost", `x.y.z=rec_${i % 7}`)),
          );
        }
        const start = performance.now();
        await db.batch(statements);
        took.push(performance.now() - start);
      }
      took.sort((a, b) => a - b);
      return { median: took[rounds / 2] as number, p95: took[Math.floor(rounds * 0.95)] as number };
    };
    // Warm, then alternate so neither side gets the warmer connection.
    await time(false);
    const without = await time(false);
    const withOne = await time(true);
    console.log(
      `a write's batch: median ${without.median.toFixed(3)} ms (p95 ${without.p95.toFixed(3)}) ` +
        `without a NOTIFY, ${withOne.median.toFixed(3)} ms (p95 ${withOne.p95.toFixed(3)}) with one`,
    );
    // A statement in the same round trip: well under a millisecond on a local Postgres.
    expect(withOne.median - without.median).toBeLessThan(2);
  });
});
