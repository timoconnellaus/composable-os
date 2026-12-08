// The shared meter (stage 67 step 5, ./database-meter.ts): one interface on both runs, and the
// same counts on both, so a cost test asserts one number.
import { catalogue } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { dialect, meterDatabase } from "./database.ts";
import { context, createUser, unique } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
});

describe("meterDatabase", () => {
  it("counts a read as one statement in one round trip", async () => {
    const meter = meterDatabase();
    await meter.db.query
      .selectFrom("core_settings")
      .select("key")
      .where("key", "=", "approval_policy")
      .execute();
    expect(meter.statements).toBe(1);
    expect(meter.roundTrips).toBe(1);
    expect(meter.bound).toEqual([1]);
    expect(meter.log[0]?.sql).toMatch(/core_settings/);
    meter.reset();
    expect([meter.statements, meter.roundTrips, meter.log.length]).toEqual([0, 0, 0]);
  });

  it("counts a batch as its statements in one round trip", async () => {
    const meter = meterDatabase();
    const now = new Date().toISOString();
    await meter.db.batch(
      [1, 2, 3].map((n) =>
        meter.db.query
          .insertInto("core_settings")
          .values({ key: unique(`meter${n}`), value: JSON.stringify(n), updated_at: now }),
      ),
    );
    expect(meter.statements).toBe(3);
    expect(meter.roundTrips).toBe(1);
    expect(meter.bound).toEqual([3, 3, 3]);
  });

  it("counts an operation the same on both runs", async () => {
    const meter = meterDatabase();
    // Warm: the first call of a file loads what core keeps between requests.
    await invoke(
      "person.create",
      { displayName: unique("Warm") },
      context(admin, { db: meter.db }),
    );
    meter.reset();
    await invoke("person.create", { displayName: unique("Ada") }, context(admin, { db: meter.db }));
    expect({ statements: meter.statements, roundTrips: meter.roundTrips }).toEqual(PERSON_CREATE);
  });

  it("counts a read of the catalogue as a schema scan", async () => {
    const meter = meterDatabase();
    await catalogue(meter.db, ["table"]);
    expect(meter.schemaScans).toBe(1);
    expect(meter.statements).toBe(1);
  });

  it("keeps D1's rows read on the D1 run only", async () => {
    const meter = meterDatabase();
    await meter.db.query.selectFrom("core_settings").select("key").execute();
    if (dialect === "d1") expect(meter.rowsRead).toBeGreaterThan(0);
    else expect(meter.rowsRead).toBeNull();
  });
});

/** What creating a person costs once warm, on either run. */
const PERSON_CREATE = { statements: 16, roundTrips: 9 };
