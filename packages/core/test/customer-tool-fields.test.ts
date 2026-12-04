// ADR 0414, amended by ADR 0862 (stage 59 step 5): a customer's tool may set read-only fields of
// its own extension's object that it lists in its customerFields, and only when it makes the
// caller's record through the seam. Never on a later change through the same tool, never a
// read-only field it does not list, never a fact a stage waits on; whose record it is (the customer
// field, read-only here) is the seam's to set, to the caller. Real D1, real bindings; the pack is
// installed as a shipped one so its tool is open to customers.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  invokeByName,
  type OutsideInvocationContext,
} from "../src/index.ts";
import { outside } from "./customer-fixtures.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const EXT = extId("ctf");
const REPORT = `${EXT}.report`;

const objects = {
  step: {
    label: "Step",
    plural: "Steps",
    titleField: "name",
    navigation: "settings",
    fields: {
      name: { type: "text", label: "Name", required: true },
      type: {
        type: "select",
        label: "Type",
        options: [
          { value: "open", label: "Open" },
          { value: "won", label: "Won" },
        ],
      },
      position: { type: "number", label: "Position" },
      needs: {
        type: "multiSelect",
        label: "Needs",
        options: [{ value: "acceptedAt", label: "Accepted at" }],
      },
    },
  },
  report: {
    label: "Report",
    plural: "Reports",
    titleField: "subject",
    fields: {
      subject: { type: "text", label: "Subject", readOnly: true },
      body: { type: "text", label: "Body", readOnly: true },
      // Read-only and not in the tool's customerFields: the tool never sets it.
      staffNote: { type: "text", label: "Staff note", readOnly: true },
      // A fact a stage waits on (ADR 0750): the host's alone, whatever a tool lists.
      acceptedAt: { type: "datetime", label: "Accepted at", readOnly: true },
      step: { type: "relation", label: "Step", to: `${EXT}.step` },
      // Whose it is: read-only to everyone, set by the seam to the caller.
      owner: { type: "relation", label: "Owner", to: "person", readOnly: true },
    },
    stages: {
      field: "step",
      stage: { type: "type", order: "position", requiredFields: "needs" },
      requiredByType: { won: ["acceptedAt"] },
    },
    customer: {
      field: "owner",
      read: ["subject", "body", "staffNote", "acceptedAt", "createdAt"],
      write: [],
    },
  },
};

let admin: ActingUser;
let alex: CustomerPrincipal;
let bea: CustomerPrincipal;

// A call made by the pack's customer tool `make` for this customer (as the runner makes it).
const asTool = (principal: CustomerPrincipal): OutsideInvocationContext =>
  outside(principal, { tool: { extension: EXT, tool: "make" } });

async function refusal(call: Promise<unknown>) {
  const error = (await call.then(
    () => null,
    (e: unknown) => e,
  )) as { code?: string; message?: string; details?: Record<string, unknown> } | null;
  expect(error, "the write should be refused").not.toBeNull();
  return { code: error?.code, message: error?.message, details: error?.details };
}

const make = (who: CustomerPrincipal, values: Record<string, unknown>) =>
  invokeByName("my.create", { object: REPORT, values }, asTool(who)) as Promise<{
    id: string;
    values: Record<string, unknown>;
  }>;

async function person(name: string): Promise<CustomerPrincipal> {
  const made = await invoke("person.create", { givenName: name }, context(admin));
  return { kind: "customer", customerId: `cus_${unique(name)}`, personId: made.id };
}

beforeAll(async () => {
  admin = await createUser("admin");
  const m = manifest(EXT, { objects } as never);
  await reconcile(m);
  // The pack as a shipped one, its tool open to customers and listing three read-only fields.
  const shipped = {
    ...m,
    tools: {
      make: {
        description: "Make a report",
        risk: "write",
        audiences: ["customer"],
        customerFields: { [REPORT]: ["subject", "body", "acceptedAt"] },
      },
    },
  };
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(EXT, JSON.stringify(shipped), admin.id, now, now)
    .run();
  alex = await person("Alex");
  bea = await person("Bea");
}, 60_000);

describe("a customer's tool setting read-only fields it lists (ADR 0862)", () => {
  it("sets them when it makes the caller's record, and the seam sets whose it is", async () => {
    const made = await make(alex, { subject: "Pedal", body: "It clicks" });
    const record = (await invoke(
      "record.get",
      { object: REPORT, id: made.id },
      context(admin),
    )) as { values: Record<string, unknown> };
    expect(record.values).toMatchObject({
      subject: "Pedal",
      body: "It clicks",
      owner: alex.personId,
    });
    // The caller reads it as theirs, with when it was made.
    const mine = (await invokeByName("my.get", { object: REPORT, id: made.id }, outside(alex))) as {
      values: Record<string, unknown>;
    };
    expect(mine.values).toMatchObject({ subject: "Pedal", body: "It clicks" });
    expect(typeof mine.values.createdAt).toBe("string");
  });

  it("never sets the customer field to anyone but the caller", async () => {
    const refused = await refusal(
      make(alex, { subject: "Seat", body: "Loose", owner: bea.personId }),
    );
    expect(refused.code).toBe("invalid_input");
    expect(refused.details).toMatchObject({ field: "owner" });
  });

  it("refuses the same field on a change through the same tool", async () => {
    const made = await make(alex, { subject: "Belt", body: "Slips" });
    const refused = await refusal(
      invokeByName(
        "my.update",
        { object: REPORT, id: made.id, values: { subject: "Belt torn" } },
        asTool(alex),
      ),
    );
    expect(refused.code).toBe("invalid_input");
    expect(refused.message).toBe(`${REPORT}.subject is set automatically and cannot be written`);
    expect(refused.details).toMatchObject({ field: "subject" });
  });

  it("refuses a read-only field the tool does not list", async () => {
    const refused = await refusal(make(alex, { subject: "Rope", staffNote: "fine" }));
    expect(refused.code).toBe("invalid_input");
    expect(refused.details).toMatchObject({ field: "staffNote" });
  });

  it("refuses a fact a stage waits on, even listed", async () => {
    const refused = await refusal(
      make(alex, { subject: "Mat", acceptedAt: new Date().toISOString() }),
    );
    expect(refused.code).toBe("invalid_input");
    expect(refused.message).toBe(`${REPORT}.acceptedAt is set automatically and cannot be written`);
    expect(refused.details).toMatchObject({ field: "acceptedAt" });
  });

  it("gives a direct caller none of it: my.create is the tool's alone", async () => {
    const refused = await refusal(
      invokeByName("my.create", { object: REPORT, values: { subject: "Bar" } }, outside(alex)),
    );
    expect(refused.code).toBe("unknown_operation");
  });
});
