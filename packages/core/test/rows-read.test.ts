// D1 bills rows read, i.e. rows scanned, not rows returned (docs/research/cloudflare-cost-audit.md).
// These budgets hold the hot read paths to their index plans on a seeded database: their
// statements on both databases (meterDatabase, ./database.ts), their rows read on D1 until the
// switch. Before migration 0050 a 50-row person.list scanned every person about four times over,
// and search.global's hydration scanned every person once.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { meterDatabase } from "./database.ts";
import { createUser, seed } from "./helpers.ts";

const PEOPLE = 3000;
const meter = meterDatabase();
const db = meter.db;

let member: ActingUser;
let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await seed({ people: PEOPLE, organisations: 600, activities: 600, tasks: 400 });
}, 120_000);

/**
 * What a call costs itself: its statements. A cold call may read the catalogue once (the schema
 * cache), counted apart.
 */
async function read(name: string, input: unknown, user = member): Promise<{ statements: number }> {
  meter.reset();
  await invokeByName(name, input, { actor: "human", user, origin: { surface: "ui" }, db });
  expect(meter.schemaScans, name).toBeLessThanOrEqual(1);
  return { statements: meter.statements - meter.schemaScans };
}

/** A call held to `statements`. */
function expectCost(cost: { statements: number }, budget: { statements: number }): void {
  expect(cost.statements).toBeLessThanOrEqual(budget.statements);
}

describe("the cost of hot paths", () => {
  it("list pages in the default order walk the sort index", async () => {
    // A cold call loads the viewer's and the schema's caches (its one read of the catalogue is
    // counted apart); a warm one reads the page and never reads the catalogue.
    expectCost(await read("person.list", { limit: 50 }), { statements: 7 });
    expectCost(await read("person.list", { limit: 50 }), { statements: 4 });
    expect(meter.schemaScans).toBe(0);
    expectCost(await read("organisation.list", { limit: 50 }), { statements: 4 });
    expectCost(await read("activity.list", { limit: 50 }), { statements: 8 });
    expectCost(await read("task.list", { limit: 50 }), { statements: 6 });
  });

  it("other sorts order ids first instead of computing every view column for every row", async () => {
    // One pass over people (plus the primary-affiliation join), not ~9 rows per person.
    expectCost(
      await read("person.list", { limit: 50, sort: { field: "createdAt", direction: "desc" } }),
      { statements: 5 },
    );
  });

  it("search hydrates hits by primary key", async () => {
    expectCost(await read("search.global", { query: "ada" }), { statements: 5 });
  });

  it("the Trash reads only trashed rows", async () => {
    expectCost(await read("trash.list", {}, admin), { statements: 4 });
  });
});
