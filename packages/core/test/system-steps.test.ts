// COS-51 (ADR 0520, amended 2026-12-08): no step the host runs as the system user stalls in the
// approval queue. A queued call made as the system user could never be applied (approving it
// fails: "The user system no longer exists"), so:
//   - the host's own steps that carry out what a person or a declaration already set are host
//     steps (`hostStep`): from the system origin a `review` becomes `auto`; a deny still applies;
//     from any other origin they are judged as usual;
//   - an operation only automation may call is a host step or bookkeeping, or is named below
//     with why (the registry rule);
//   - any other call the system user makes from the system origin that the gate would queue is
//     refused, saying why, audited and logged, and nothing is queued.
// What each of the seven host steps does under a floor and under `cautious` is proved beside its
// own fixtures: order-payments.test.ts (order.expireDue, order.applyPaymentEvent), content.test.ts
// (record.publishDue), published-text.test.ts (content.reindex), retention.test.ts (audit.purge),
// trash.test.ts (trash.purge), and apps/runner/test/bookings-drop-in.test.ts
// (order.releaseUnsettled, and order.refundDue as bookkeeping).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  type CoreOperationName,
  coreOperations,
  coreRegistry,
  createInvoker,
  createRegistry,
  defineOperation,
  type GateFloor,
  type InvocationContext,
  invoke,
  invokeByName,
  SYSTEM_USER,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { createUser, db, refusal, setPreset, unique } from "./helpers.ts";

/** The seven host steps COS-51 made, each with an input its gate can judge. */
const SEVEN: readonly [CoreOperationName, Record<string, unknown>][] = [
  ["order.expireDue", {}],
  ["order.releaseUnsettled", { object: "x_nothing.thing", recordId: "rec_nothing" }],
  ["order.applyPaymentEvent", { provider: "fake", eventId: "fevt_nothing" }],
  ["record.publishDue", {}],
  ["content.reindex", {}],
  ["audit.purge", {}],
  ["trash.purge", {}],
];

/**
 * Operations only automation may call that are neither host steps nor bookkeeping, each with why.
 * Keep it short: a new one belongs here only when a queued call of it can be approved.
 */
const AUTOMATION_ONLY_EXCEPTIONS: Readonly<Partial<Record<CoreOperationName, string>>> = {
  // Run as the connection's real user, never the system user, from the integration event's
  // origin: a queued ingest can be approved and applied (COS-51, out of scope).
  "sync.ingest": "runs as a real user; a queued call can be approved",
  // A read, which the gate never queues: a shipped pack's automation asks who is on leave (stage
  // 176, ADR 2361).
  "staffing.now": "a read; no call of it is ever queued",
};

const REVIEW_FLOOR: GateFloor = { automation: { "*": "review" } };
const DENY_FLOOR: GateFloor = { automation: { "*": "deny" } };

/** How the host's crons call a step: the system user, from the system origin. */
function asSystem(name: string, extra: Partial<InvocationContext> = {}): InvocationContext {
  return {
    actor: "automation",
    user: SYSTEM_USER,
    origin: { surface: "system", automationId: `test.${name}` },
    db,
    ...extra,
  };
}

async function pendingFor(operation: string, since: string): Promise<number> {
  const row = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_pending_action WHERE operation = ? AND created_at >= ?",
    operation,
    since,
  );
  return Number(row?.n ?? 0);
}

async function lastAudit(operation: string, userId: string) {
  return rawSql.first<{ gate: string; outcome: string; error: string | null }>(
    "SELECT gate_decision AS gate, outcome, error FROM core_audit WHERE operation = ? AND user_id = ? ORDER BY at DESC, id DESC LIMIT 1",
    operation,
    userId,
  );
}

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  await setPreset("balanced");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the registry rule (example 10)", () => {
  it("an operation only automation may call is a host step or bookkeeping, or a named exception", () => {
    const automationOnly = coreOperations.filter(
      (op) =>
        op.actors !== undefined &&
        op.actors.length > 0 &&
        op.actors.every((a) => a === "automation"),
    );
    const unmarked = automationOnly
      .filter((op) => !op.hostStep && !op.bookkeeping)
      .map((op) => op.name)
      .filter((name) => !(name in AUTOMATION_ONLY_EXCEPTIONS));
    expect(unmarked).toEqual([]);
    // Each exception is still such an operation, and still unmarked: a stale entry is removed.
    for (const name of Object.keys(AUTOMATION_ONLY_EXCEPTIONS) as CoreOperationName[]) {
      const op = coreRegistry.require(name);
      expect(op.actors, name).toEqual(["automation"]);
      expect(Boolean(op.hostStep || op.bookkeeping), name).toBe(false);
    }
  });

  it("the seven are host steps", () => {
    for (const [name] of SEVEN) expect(coreRegistry.require(name).hostStep, name).toBe(true);
  });
});

describe("a deny still refuses the seven from the system origin (example 8)", () => {
  for (const [name, input] of SEVEN) {
    it(name, async () => {
      const since = new Date().toISOString();
      const out = await refusal(invokeByName(name, input, asSystem(name, { floor: DENY_FLOOR })));
      expect(out.code).toBe("denied");
      expect(await pendingFor(name, since)).toBe(0);
      expect(await lastAudit(name, SYSTEM_USER.id)).toMatchObject({
        gate: "deny",
        outcome: "denied",
      });
    });
  }
});

describe("from any origin but the system, the seven are judged as usual (example 9)", () => {
  for (const [name, input] of SEVEN) {
    it(name, async () => {
      // An automation of the org's (not the host's), as a person, under a floor that reviews
      // automation: the gate's review stands (queued), or the handler refuses; never applied.
      const out = await refusal(
        invokeByName(name, input, {
          actor: "automation",
          user: admin,
          origin: { surface: "automation", automationId: unique("auto") },
          db,
          floor: REVIEW_FLOOR,
        }),
      );
      expect(out.code).not.toBe("denied");
      const audit = await lastAudit(name, admin.id);
      expect(audit?.gate).toBe("review");
      expect(audit?.outcome).not.toBe("ok");
    });
  }
});

describe("any other system-origin call the gate would queue is refused (example 11)", () => {
  it("a write the floor sends to review: refused, audited, logged, nothing queued", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const since = new Date().toISOString();
    const name = unique("Sys");
    const out = await refusal(
      invoke(
        "person.create",
        { givenName: name },
        asSystem("person.create", { floor: REVIEW_FLOOR }),
      ),
    );
    expect(out.code).toBe("denied");
    expect(out.message).toContain("person.create");
    expect(out.message).toMatch(/system step cannot wait for review/i);
    expect(out.details).toMatchObject({ rule: "system_review", operation: "person.create" });
    expect(await pendingFor("person.create", since)).toBe(0);
    const made = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_person WHERE given_name = ?",
      name,
    );
    expect(Number(made?.n)).toBe(0);
    expect(await lastAudit("person.create", SYSTEM_USER.id)).toMatchObject({
      gate: "review",
      outcome: "denied",
    });
    expect(logged.mock.calls.some((call) => String(call[0]).includes("person.create"))).toBe(true);
  });

  it("a forced review (alwaysReview) from the system origin is refused too", async () => {
    const forced = defineOperation({
      name: "fixture.alwaysReviewed",
      description: "Test fixture: a write that always waits for a person.",
      input: z.object({}),
      output: z.object({ ok: z.boolean() }),
      permission: "records:write",
      risk: "write",
      alwaysReview: true,
      async handler() {
        return { ok: true };
      },
    });
    const { invokeByName: call } = createInvoker(createRegistry([...coreRegistry.list(), forced]));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const since = new Date().toISOString();
    const out = await refusal(call("fixture.alwaysReviewed", {}, asSystem("forced")));
    expect(out.details).toMatchObject({ rule: "system_review" });
    expect(await pendingFor("fixture.alwaysReviewed", since)).toBe(0);
  });

  it("a real user's system-origin call still queues", async () => {
    // The real user's call can be approved (a person's agent job, ADR 0344): it waits as before.
    const out = await refusal(
      invoke(
        "person.create",
        { givenName: unique("Queued") },
        {
          actor: "automation",
          user: admin,
          origin: { surface: "system", automationId: "test.real-user" },
          db,
          floor: REVIEW_FLOOR,
        },
      ),
    );
    expect(out.code).toBe("pending_approval");
  });
});
