// Who is calling is resolved on every staff request (resolveActingUser): one row of core_user's
// primary key, however many accounts there are, not a read of the whole table
// (docs/cloudflare-costs.md). A user known only by email (a Cloudflare Access user whose id is
// not a row) is still found, case-insensitively, as before.
import { beforeAll, describe, expect, it } from "vitest";
import { newId, resolveActingUser } from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";

const meter = meterDatabase();
const db = meter.db;
const target = { id: newId("user"), email: "cost-target@example.com" };

describe("resolveActingUser's cost", () => {
  beforeAll(async () => {
    const now = new Date().toISOString();
    const insert = (...params: unknown[]) =>
      rawSql.statement(
        "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, 'Staff', ?, true, ?, ?, 'member')",
        ...params,
      );
    const rows = [
      target,
      ...Array.from({ length: 300 }, (_, i) => ({
        id: newId("user"),
        email: `cost-staff-${i}@example.com`,
      })),
    ];
    await rawSql.batch(rows.map((u) => insert(u.id, u.email, now, now)));
  });

  it("reads one row for a user found by id", async () => {
    meter.reset();
    const user = await resolveActingUser(db, {
      userId: target.id,
      email: target.email,
      name: "Staff",
    });
    expect(user.id).toBe(target.id);
    // One statement by the primary key; on D1 (for the overlap) its rows read too.
    expect(meter.statements).toBe(1);
    if (meter.rowsRead !== null) expect(meter.rowsRead).toBeLessThanOrEqual(2);
  });

  it("still finds a user by email, whatever its case, when the id is not a row", async () => {
    const user = await resolveActingUser(db, {
      userId: "access-subject-1",
      email: "Cost-Target@Example.com",
      name: "Staff",
    });
    expect(user.id).toBe(target.id);
  });
});
