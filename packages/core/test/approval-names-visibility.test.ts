// Issue #695: an approval's names are the names its reader may see, read through the visibility
// seam, never from the tables directly. The same queued action read by the admin names every
// record in it; read by a customer, it names their own order and nothing else: not another
// customer's order (a record they may not see) and not a supplier (an object they may not read).
// Only staff call approval.get, and staff see every record today, so the reader that differs is
// a customer, read by the function approval.get and approval.status name with.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { withRecordNames } from "../src/approvals/names.ts";
import { type ActingUser, invoke, PendingApprovalError } from "../src/index.ts";
import {
  type Customer,
  createCustomer,
  createSupplier,
  installShop,
  ORDER,
  SUPPLIER,
} from "./customer-fixtures.ts";
import { context, createUser, db, refusal, setPreset, unique } from "./helpers.ts";

let admin: ActingUser;
let a: Customer;
let b: Customer;
let supplier: string;

beforeAll(async () => {
  admin = await createUser("admin");
  await installShop();
  a = await createCustomer(admin, "A");
  b = await createCustomer(admin, "B");
  supplier = (await createSupplier(admin)).id;
}, 60_000);

const orderOf = (customer: Customer): string => customer.records[ORDER]?.[0] as string;

type Action = Parameters<typeof withRecordNames>[1][number] & { names: Record<string, string> };

describe("an approval names only what its reader may see (issue #695)", () => {
  it("names a customer's own order, never another's order or a supplier", async () => {
    const mine = orderOf(a);
    const theirs = orderOf(b);
    await setPreset("cautious");
    let pending: PendingApprovalError["pending"];
    try {
      const mcp = context(admin, {
        actor: "mcp",
        origin: { surface: "mcp", clientId: "c", clientName: "T", sessionId: unique("s") },
      });
      const error = await refusal(
        invoke("record.update", { object: ORDER, id: mine, values: { note: "Wrap it" } }, mcp),
      );
      expect(error).toBeInstanceOf(PendingApprovalError);
      pending = (error as unknown as PendingApprovalError).pending;
    } finally {
      await setPreset("balanced");
    }
    // As a change to several records is stored: one preview entry for each, all three in it.
    const entry = (object: string, id: string) => ({
      object,
      id,
      action: "update",
      diff: { note: { before: null, after: "Wrap it" } },
    });
    await env.DB.prepare("UPDATE core_pending_action SET preview = ? WHERE id = ?")
      .bind(
        JSON.stringify([entry(ORDER, mine), entry(ORDER, theirs), entry(SUPPLIER, supplier)]),
        pending.actionId,
      )
      .run();

    const set = (await invoke(
      "approval.get",
      { changeSetId: pending.changeSetId },
      context(admin),
    )) as { actions: Action[] };
    const action = set.actions[0] as Action;
    // The admin sees every record: all three are named.
    expect(Object.keys(action.names).sort()).toEqual([mine, theirs, supplier].sort());

    // The same action, read by customer A through the seam.
    const [asA] = await withRecordNames({ principal: a.principal, db: db.query }, [action]);
    expect(asA?.names).toEqual({ [mine]: action.names[mine] });
    expect(asA?.names[theirs]).toBeUndefined();
    expect(asA?.names[supplier]).toBeUndefined();
  });
});
