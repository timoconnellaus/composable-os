// Stage 4b on the host side, with the real Deals manifest (no sandbox: apps/runner/test/deals.test.ts
// covers the executor): the reconciler's seeds and indexes, seed ids shared with `pnpm db:seed`,
// the base currency setting, the stage behaviour on the demo dataset, and the cost of the hot deal
// queries: their statements on both databases (meterDatabase, ./database.ts), their rows read on
// D1 until the switch (D1 bills rows scanned).
import { jsonColumn } from "@composable-os/db";
import { seedRecordId as dbSeedRecordId } from "@composable-os/db/seed";
import deals from "@composable-os/pack-deals";
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, seedRecordId } from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser, db as plainDb, seed } from "./helpers.ts";

const NB = seedRecordId("deals", "pipeline", "newBusiness");
const DEALS = 3000;
const meter = meterDatabase();
const db = meter.db;

let admin: ActingUser;
let member: ActingUser;
let orgId: string;
let ownerId: string;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await reconcile(toManifest(deals));
  await seed({
    people: 600,
    organisations: 400,
    activities: 100,
    tasks: 50,
    deals: DEALS,
    owners: [admin.id, member.id],
    dealsUntil: "2026-11-01",
  });
  const org = await rawSql.first<{ organisation: string }>(
    "SELECT organisation FROM x_deals_deal GROUP BY organisation ORDER BY count(*) DESC LIMIT 1",
  );
  orgId = org?.organisation as string;
  ownerId = member.id;
}, 120_000);

/** The query reader's own statements around a query on Postgres (packages/db/src/query-sql.ts). */
const QUERY_READER = /^(SELECT pg_catalog\.set_config\(|RESET ALL$)/;
/** A read of the catalogue (the meter's `schemaScans` counts the reader's settings too). */
const CATALOGUE = /\bsqlite_(master|schema)\b|\bpg_catalog\.pg_\w+|\binformation_schema\./;

/**
 * What a call costs: its statements on both databases, but the query reader's own and the reads
 * of the catalogue (a cold call's: the schema's names, and on Postgres a result's type names), and
 * on D1 its rows read (null on Postgres).
 */
async function read(
  name: string,
  input: unknown,
  user = member,
): Promise<{ statements: number; rows: number | null }> {
  meter.reset();
  await invokeByName(name, input, { actor: "human", user, origin: { surface: "ui" }, db });
  const own = meter.log.filter((s) => !QUERY_READER.test(s.sql));
  const scans = own.filter((s) => CATALOGUE.test(s.sql)).length;
  expect(scans, name).toBeLessThanOrEqual(2);
  return { statements: own.length - scans, rows: meter.rowsRead };
}

/** A call held to `statements` on both databases and, on D1 until the switch, to `rows` read. */
function expectCost(
  cost: { statements: number; rows: number | null },
  budget: { statements: number; rows: number },
): void {
  expect(cost.statements).toBeLessThanOrEqual(budget.statements);
  if (cost.rows !== null) expect(cost.rows).toBeLessThanOrEqual(budget.rows);
}

describe("Deals on the host", () => {
  it("gives seed records the ids pnpm db:seed uses", () => {
    for (const [object, key] of [
      ["pipeline", "newBusiness"],
      ["stage", "nbLost"],
      ["stage", "rnChurned"],
    ]) {
      expect(dbSeedRecordId("deals", object as string, key as string)).toBe(
        seedRecordId("deals", object as string, key as string),
      );
    }
    expect(NB).toMatch(/^rec_[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("seeds pipelines and stages once, and re-reconciling changes nothing", async () => {
    const results = await rawSql.all<{
      name: string;
      type: string;
      probability: number;
      required_fields: string;
    }>(
      "SELECT s.name, s.type, s.probability, s.required_fields FROM rec_x_deals_stage s WHERE s.pipeline = ? ORDER BY s.position",
      NB,
    );
    expect(results.map((r) => [r.name, r.type, r.probability])).toEqual([
      ["Lead", "open", 10],
      ["Qualified", "open", 25],
      ["Proposal", "open", 50],
      ["Negotiation", "open", 75],
      ["Won", "won", 100],
      ["Lost", "lost", 0],
    ]);
    expect(jsonColumn(results[2]?.required_fields ?? "[]")).toEqual(["value", "expectedClose"]);
    const again = await reconcile(toManifest(deals));
    expect(again.changes).toEqual([]);
  });

  it("drops an index the manifest no longer declares", async () => {
    const manifest = toManifest(deals);
    const deal = manifest.objects.deal;
    if (!deal) throw new Error("no deal object");
    const plan = await reconcile({
      ...manifest,
      objects: { ...manifest.objects, deal: { ...deal, indexes: [["stage"]] } },
    });
    expect(plan.changes.filter((c) => c.kind === "drop_index").map((c) => c.detail)).toContain(
      "x_deals_deal__organisation",
    );
    const restored = await reconcile(manifest);
    expect(restored.changes.filter((c) => c.kind === "add_index")).toHaveLength(6);
  });

  it("keeps the base currency in settings; currency fields without one use it", async () => {
    expect(await invokeByName("settings.get", {}, context(member))).toMatchObject({
      baseCurrency: "USD",
    });
    await expect(
      invokeByName("settings.update", { baseCurrency: "EUR" }, context(member)),
    ).rejects.toMatchObject({ code: "forbidden" });
    await invokeByName("settings.update", { baseCurrency: "AUD" }, context(admin));
    expect(await invokeByName("settings.get", {}, context(member))).toMatchObject({
      baseCurrency: "AUD",
    });
    await invokeByName("settings.update", { baseCurrency: "USD" }, context(admin));
    const { objects } = (await invokeByName(
      "schema.objects",
      { object: "deals.deal" },
      context(member),
    )) as { objects: { fields: { name: string; options: Record<string, unknown> | null }[] }[] };
    const value = objects[0]?.fields.find((f) => f.name === "value");
    expect(value?.options?.currency).toBeUndefined();
  });

  it("seeded demo deals are consistent with their stage history", async () => {
    const bad = await rawSql.first<{ n: number }>(`SELECT count(*) AS n FROM rec_x_deals_deal d
       JOIN rec_stage_history h ON h.record_id = d.id AND h.is_current
       WHERE h.stage_id != d.stage OR h.stage_type != d.status`);
    expect(bad?.n).toBe(0);
    const current = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM rec_stage_history WHERE object_type = 'deals.deal' AND is_current",
    );
    expect(current?.n).toBe(DEALS);
    const closed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM rec_x_deals_deal WHERE (status = 'open') != (closed_at IS NULL)",
    );
    expect(closed?.n).toBe(0);
  });

  it("a demo deal keeps moving under the stage rules", async () => {
    const open = await rawSql.first<{ id: string }>(
      "SELECT id FROM rec_x_deals_deal WHERE status = 'open' AND pipeline = ? LIMIT 1",
      NB,
    );
    await expect(
      invokeByName(
        "record.update",
        {
          object: "deals.deal",
          id: open?.id,
          values: { stage: seedRecordId("deals", "stage", "nbLost") },
        },
        context(member, { db: plainDb }),
      ),
    ).rejects.toMatchObject({ details: { field: "lostReason" } });
  });
});

describe("the cost of hot deal queries", () => {
  /** Live deals matching `where`: what an index walk reads (index entry plus row). */
  async function matching(where: string, ...params: unknown[]): Promise<number> {
    const row = await rawSql.first<{ n: number }>(
      `SELECT count(*) AS n FROM x_deals_deal WHERE deleted_at IS NULL AND ${where}`,
      ...params,
    );
    return Number(row?.n ?? 0);
  }
  /** At most an index walk over the matches (2 rows each) plus overhead; a scan reads every deal. */
  const budget = (n: number) => Math.min(2 * n + 150, DEALS);
  /** A page of deals: the list's own reads (measured), whatever the filter. */
  const LIST = 5;

  it("lists walk their indexes instead of scanning every deal", async () => {
    // Open deals by close date (My open deals, Closing this month): the sort index stops at 50.
    expectCost(
      await read("record.list", {
        object: "deals.deal",
        filter: { field: "status", op: "eq", value: "open" },
        sort: { field: "expectedClose", direction: "asc" },
        limit: 50,
      }),
      { statements: LIST, rows: 499 },
    );
    // An owner's open deals.
    expectCost(
      await read("record.list", {
        object: "deals.deal",
        filter: {
          and: [
            { field: "owner", op: "eq", value: ownerId },
            { field: "status", op: "eq", value: "open" },
          ],
        },
        limit: 50,
      }),
      { statements: LIST, rows: budget(await matching("owner = ? AND status = 'open'", ownerId)) },
    );
    // An organisation's deals (the Deals tab).
    expectCost(
      await read("record.list", {
        object: "deals.deal",
        filter: { field: "organisation", op: "eq", value: orgId },
        limit: 50,
      }),
      { statements: LIST, rows: budget(await matching("organisation = ?", orgId)) },
    );
    // A board column: one stage.
    const proposal = seedRecordId("deals", "stage", "nbProposal");
    expectCost(
      await read("record.list", {
        object: "deals.deal",
        filter: { field: "stage", op: "eq", value: proposal },
        limit: 50,
      }),
      { statements: LIST, rows: budget(await matching("stage = ?", proposal)) },
    );
    // Won in a period.
    expectCost(
      await read("record.list", {
        object: "deals.deal",
        filter: {
          and: [
            { field: "status", op: "eq", value: "won" },
            { field: "closedAt", op: "gte", value: "2026-10-15" },
          ],
        },
        limit: 50,
      }),
      {
        statements: LIST,
        rows: budget(await matching("status = 'won' AND closed_at >= '2026-10-15'")),
      },
    );
  });

  it("stage history of one deal reads by its index", async () => {
    const one = await rawSql.first<{ id: string }>("SELECT id FROM x_deals_deal LIMIT 1");
    // query.sql's guard reads the catalogue (sqlite_master on D1, which grows with the schema);
    // the history itself reads a few index rows, and a scan would read far more than this margin.
    const schema =
      meter.dialect === "d1"
        ? await rawSql.first<{ n: number }>("SELECT count(*) AS n FROM sqlite_master")
        : null;
    expectCost(
      await read("query.sql", {
        sql: "SELECT stage_id, entered_at, left_at FROM rec_stage_history WHERE object_type = 'deals.deal' AND record_id = ? ORDER BY entered_at",
        params: [one?.id ?? ""],
      }),
      { statements: 4, rows: (schema?.n ?? 0) + 99 },
    );
  });

  it("a stage move reads a handful of rows", async () => {
    const open = await rawSql.first<{ id: string }>(
      "SELECT id FROM rec_x_deals_deal WHERE status = 'open' AND pipeline = ? LIMIT 1",
      NB,
    );
    expectCost(
      await read("record.update", {
        object: "deals.deal",
        id: open?.id,
        values: { stage: seedRecordId("deals", "stage", "nbQualified"), owner: member.id },
      }),
      { statements: 16, rows: 199 },
    );
  });
});

describe("CSV import and export of deals", () => {
  it("previews, then imports deals by names, with stage rules and history", async () => {
    const org = await rawSql.first<{ id: string; name: string }>(
      "SELECT id, name FROM rec_organisation WHERE id = ?",
      orgId,
    );
    const csv = [
      "Name,Value,Pipeline,Stage,Organisation,Owner,Expected close,Lost reason",
      `Imported one,"$12,000",New business,Proposal,${org?.name},${member.email},2026-12-01,`,
      "Imported two,500,new business,,,,,",
      "Imported three,100,New business,Lost,,,,",
      "Imported four,100,Nope,,,,,",
    ].join("\n");
    const preview = (await invokeByName(
      "import.records.preview",
      { object: "deals.deal", csv },
      context(member),
    )) as {
      mapping: Record<string, string | null>;
      rows: { row: number; values: Record<string, unknown>; errors: string[] }[];
      invalid: number;
    };
    expect(preview.mapping).toMatchObject({
      Name: "name",
      Value: "value",
      Stage: "stage",
      "Expected close": "expectedClose",
      "Lost reason": "lostReason",
    });
    expect(preview.rows[0]?.values).toMatchObject({
      value: 12000,
      pipeline: NB,
      stage: seedRecordId("deals", "stage", "nbProposal"),
      organisation: orgId,
      owner: member.id,
    });
    expect(preview.rows[3]?.errors).toEqual(['Pipeline: no match for "Nope"']);
    expect(preview.invalid).toBe(1);

    // The lost row breaks a stage rule: the whole chunk is refused, naming the row.
    await expect(
      invokeByName("import.records.commit", { object: "deals.deal", csv }, context(member)),
    ).rejects.toMatchObject({ message: expect.stringMatching(/^Row 3: Lost needs Lost reason/) });
    const done = (await invokeByName(
      "import.records.commit",
      { object: "deals.deal", csv, skipInvalid: true },
      context(member),
    )) as { created: string[]; skipped: { row: number }[]; next: number | null };
    expect(done.created).toHaveLength(2);
    expect(done.skipped.map((s) => s.row)).toEqual([3, 4]);
    expect(done.next).toBeNull();
    const second = (await invokeByName(
      "record.get",
      { object: "deals.deal", id: done.created[1] },
      context(member),
    )) as { values: Record<string, unknown> };
    expect(second.values).toMatchObject({ stage: seedRecordId("deals", "stage", "nbLead") });
    const historyRows = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_transition_history WHERE record_id IN (?, ?)",
      done.created[0],
      done.created[1],
    );
    expect(historyRows?.n).toBe(2);
  });

  it("exports deals to CSV that maps back on import", async () => {
    const out = (await invokeByName(
      "export.csv",
      {
        object: "deals.deal",
        filter: { field: "organisation", op: "eq", value: orgId },
        columns: ["name", "value", "pipeline", "stage", "status"],
      },
      context(member),
    )) as { csv: string };
    const [header, first] = out.csv.split("\r\n");
    expect(header).toBe("name,value,pipeline,stage,status");
    expect(first).toContain(",rec_");
    const preview = (await invokeByName(
      "import.records.preview",
      { object: "deals.deal", csv: out.csv },
      context(member),
    )) as { mapping: Record<string, string | null>; invalid: number };
    // status is set from the stage, so it is not importable.
    expect(preview.mapping).toEqual({
      name: "name",
      value: "value",
      pipeline: "pipeline",
      stage: "stage",
      status: null,
    });
    expect(preview.invalid).toBe(0);
  });
});
