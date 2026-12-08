// Operation errors from the database's error normal form (stage 67 step 2). errors.ts maps a rule
// code or a unique key to the operation error it has always given (its table, REFUSALS), so the
// same failure gives the same code, message and details whether it came from SQLite's message (the
// D1 run, until the switch) or from the Postgres handle's DatabaseError. This file runs in both runs
// (vitest.postgres.config.ts): its database cases fail one real write on whichever database it has.
import { DatabaseError, type DatabaseFailure } from "@composable-os/db/errors";
import { describe, expect, it } from "vitest";
import { ConflictError, MAPPED_RULE_CODES, ruleRaised, toOperationError } from "../src/errors.ts";
import { rawSql } from "./database.ts";

const sqlite = (said: string, result = "SQLITE_CONSTRAINT_TRIGGER") =>
  new Error(`D1_ERROR: ${said}: SQLITE_CONSTRAINT (extended: ${result})`);

const postgres = (failure: DatabaseFailure) => new DatabaseError(failure);

const rule = (code: string, detail = ""): DatabaseFailure => ({
  kind: "rule",
  code,
  detail,
  sqlState: "P0001",
  message: detail ? `${code} ${detail}` : code,
});

describe("the table", () => {
  it("gives every mapped rule code's error alike from SQLite's message and from Postgres", () => {
    expect(MAPPED_RULE_CODES.size).toBeGreaterThan(100);
    for (const code of MAPPED_RULE_CODES) {
      const fromPostgres = toOperationError(postgres(rule(code)));
      expect(fromPostgres.code, code).not.toBe("internal");
      expect(fromPostgres.toJSON(), code).toEqual(toOperationError(sqlite(code)).toJSON());
    }
  });

  it("a payment guard's codes, and a code it does not map", () => {
    expect(toOperationError(postgres(rule("core_order_refund_method"))).toJSON()).toEqual({
      code: "conflict",
      message: "This payment cannot be recorded that way",
      details: { rule: "payment_guard", reason: "core_order_refund_method" },
    });
    expect(toOperationError(postgres(rule("core_not_a_rule"))).code).toBe("internal");
  });

  it("reads a rule's payload as Postgres writes jsonb (with spaces)", () => {
    const detail =
      '{"held": 1, "asked": 2, "taken": 1, "object": "x_class", "places": 2, "record": "c1", "available": 0}';
    const error = toOperationError(postgres(rule("core_capacity_refused", detail)));
    expect(error.toJSON()).toEqual(
      toOperationError(sqlite(`core_capacity_refused ${detail.replace(/ /g, "")}`)).toJSON(),
    );
    expect(error.message).toBe("Not enough places: asked for 2, 0 left");
  });

  it("a unique key by its table and leading columns, with the constraint detail SQLite's message gave", () => {
    const unique = (table: string, columns: string[]) =>
      postgres({ kind: "unique", table, columns, sqlState: "23505", message: "" });
    const keyed = (table: string, columns: string[]) =>
      sqlite(
        `UNIQUE constraint failed: ${columns.map((c) => `${table}.${c}`).join(", ")}`,
        "SQLITE_CONSTRAINT_UNIQUE",
      );
    for (const [table, columns] of [
      ["core_order_payment", ["reverses"]],
      ["core_time_entry", ["account_id", "start_key"]],
      ["core_transition_history", ["object_type", "record_id"]],
      ["core_billable_claim", ["object", "record_id"]],
      ["core_allowance_use", ["spender_type", "spender_id"]],
      ["core_location", ["name"]],
      ["x_other_post", ["slug"]],
    ] as const) {
      expect(toOperationError(unique(table, [...columns])).toJSON(), table).toEqual(
        toOperationError(keyed(table, [...columns])).toJSON(),
      );
    }
    expect(toOperationError(unique("x_other_post", ["slug"])).toJSON()).toEqual({
      code: "conflict",
      message: "A record with that value already exists",
      details: { constraint: "x_other_post.slug" },
    });
  });

  it("a check by its name, on either database", () => {
    const check = (constraint: string) =>
      postgres({ kind: "check", constraint, sqlState: "23514", message: "refused" });
    expect(toOperationError(check("core_capacity_within_places")).message).toBe(
      "Not enough places",
    );
    expect(toOperationError(check("core_location_state_check")).details).toEqual(
      toOperationError(new Error("CHECK constraint failed: state IN ('open', 'closed')")).details,
    );
  });

  it("keeps the failure for an operation's explainFailure, off the wire", () => {
    const error = toOperationError(postgres(rule("core_outside_stale")));
    expect(error.code).toBe("internal");
    expect(ruleRaised(error)).toBe("core_outside_stale");
    // Nothing more goes over the wire than before.
    expect(JSON.stringify(error)).toBe(
      JSON.stringify(toOperationError(new Error("core_outside_stale"))),
    );
    expect(ruleRaised(new ConflictError("made by hand"))).toBeUndefined();
  });
});

describe("a real failure on this run's database", () => {
  const failed = async (sql: string, ...params: unknown[]) => {
    try {
      await rawSql.run(sql, ...params);
    } catch (error) {
      return toOperationError(error);
    }
    throw new Error(`did not fail: ${sql}`);
  };

  it("a unique key gives the same conflict and constraint", async () => {
    const user = (id: string) =>
      failed(
        "INSERT INTO core_user (id, name, email, created_at, updated_at) VALUES (?, 'Ada', 'ada@example.com', '2026-12-08T00:00:00.000Z', '2026-12-08T00:00:00.000Z')",
        id,
      );
    await rawSql.run(
      "INSERT INTO core_user (id, name, email, created_at, updated_at) VALUES ('u1', 'Ada', 'ada@example.com', '2026-12-08T00:00:00.000Z', '2026-12-08T00:00:00.000Z')",
    );
    expect((await user("u2")).toJSON()).toEqual({
      code: "conflict",
      message: "A record with that value already exists",
      details: { constraint: "core_user.email" },
    });
  });

  it("a partial unique index of three columns, and a check", async () => {
    const event = (id: string, source: string) =>
      failed(
        "INSERT INTO core_integration_event (id, source, connection_id, type, external_id, payload, occurred_at, created_at) VALUES (?, ?, 'c1', 'paid', 'x1', '{}', '2026-12-08T00:00:00.000Z', '2026-12-08T00:00:00.000Z')",
        id,
        source,
      );
    await rawSql.run(
      "INSERT INTO core_integration_event (id, source, connection_id, type, external_id, payload, occurred_at, created_at) VALUES ('e1', 'webhook', 'c1', 'paid', 'x1', '{}', '2026-12-08T00:00:00.000Z', '2026-12-08T00:00:00.000Z')",
    );
    expect((await event("e2", "webhook")).details).toEqual({
      constraint:
        "core_integration_event.source, core_integration_event.connection_id, core_integration_event.external_id",
    });
    const check = await event("e3", "neither");
    expect([check.code, check.message]).toEqual(["invalid_input", "A value is not allowed"]);
  });
});
