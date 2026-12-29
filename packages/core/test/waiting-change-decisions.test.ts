// Who decides on a waiting change (ADR 0345): a rejection is held to the same rules as an approval,
// for what is rejected and for everything that goes with it. Whoever asked for a change may always
// take it back.
import { beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, newId } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser } from "./helpers.ts";

let admin: ActingUser;
let asker: ActingUser;
let desk: ActingUser;

beforeEach(async () => {
  admin = await createUser("admin");
  asker = await createUser("member");
  desk = await createUser("member");
});

interface Waiting {
  operation: string;
  input?: unknown;
  risk?: string;
  connection?: string;
  dependsOn?: string[];
}

/** A change the asker's assistant asked for, waiting. */
async function waiting(of: Waiting): Promise<string> {
  const [set, id, now] = [newId("changeSet"), newId("pendingAction"), new Date().toISOString()];
  await rawSql.run(
    "INSERT INTO core_change_set (id, user_id, actor, origin, created_at, updated_at) VALUES (?, ?, 'assistant', '{}', ?, ?)",
    set,
    asker.id,
    now,
    now,
  );
  await rawSql.run(
    `INSERT INTO core_pending_action (id, change_set_id, operation, risk, input, reason, actor,
       user_id, origin, preview, simulated, created_at, expires_at, connection_id, depends_on)
     VALUES (?, ?, ?, ?, ?, 'review', 'assistant', ?, '{}', '[]', '{}', ?, '2099-01-01T00:00:00.000Z', ?, ?)`,
    id,
    set,
    of.operation,
    of.risk ?? "write",
    JSON.stringify(of.input ?? {}),
    asker.id,
    now,
    of.connection ?? null,
    JSON.stringify(of.dependsOn ?? []),
  );
  return id;
}

const statusOf = async (id: string) =>
  (
    await rawSql.first<{ status: string }>(
      "SELECT status FROM core_pending_action WHERE id = ?",
      id,
    )
  )?.status;

const reject = (by: ActingUser, ...actionIds: string[]) =>
  invokeByName("approval.reject", { actionIds }, context(by));

const STOCK = { operation: "stock.adjust" };
const PLAIN = { operation: "person.create", input: { displayName: "Ada" } };

describe("rejecting a waiting change", () => {
  it.each([
    ["stock", STOCK, "stock:adjust"],
    ["credit", { operation: "credit.give" }, "settings:manage"],
    ["a setup change", { operation: "schema.change", risk: "schema" }, "extensions:manage"],
  ])("%s is rejected by someone who may approve it", async (_, change, permission) => {
    const id = await waiting(change);
    await expect(reject(desk, id)).rejects.toMatchObject({
      code: "forbidden",
      details: { actionId: id, permission },
    });
    expect(await statusOf(id)).toBe("pending");
    await reject(admin, id);
    expect(await statusOf(id)).toBe("rejected");
  });

  it("is the same by the card's button", async () => {
    const id = await waiting(STOCK);
    const press = (by: ActingUser) =>
      invokeByName(
        "approval.decide",
        { actionIds: [id], decision: "reject", via: "tap" },
        context(by),
      );
    await expect(press(desk)).rejects.toMatchObject({ code: "forbidden" });
    expect(await statusOf(id)).toBe("pending");
    await press(admin);
    expect(await statusOf(id)).toBe("rejected");
  });

  it("is always open to whoever asked for it", async () => {
    const id = await waiting(STOCK);
    await reject(asker, id);
    expect(await statusOf(id)).toBe("rejected");
  });

  it("is open to any staff member for a change anyone may approve", async () => {
    const id = await waiting(PLAIN);
    await reject(desk, id);
    expect(await statusOf(id)).toBe("rejected");
  });

  it("asks the same of what would be rejected with it", async () => {
    const first = await waiting(PLAIN);
    const next = await waiting({ ...STOCK, dependsOn: [first] });
    await expect(reject(desk, first)).rejects.toMatchObject({
      code: "forbidden",
      details: { actionId: next },
    });
    expect([await statusOf(first), await statusOf(next)]).toEqual(["pending", "pending"]);
    await reject(admin, first);
    expect([await statusOf(first), await statusOf(next)]).toEqual(["rejected", "rejected"]);
  });
});

describe("a draft from a person's own mailbox (ADR 0678)", () => {
  async function draft(owner: ActingUser) {
    const now = new Date().toISOString();
    const mailbox = newId("connection");
    await rawSql.run(
      "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, created_at, updated_at) VALUES (?, 'fake', 'personal', ?, 'Mailbox', ?, ?)",
      mailbox,
      owner.id,
      now,
      now,
    );
    return waiting({
      operation: "integration.outbound",
      connection: mailbox,
      input: { vendor: "fake", fields: [], contact: { personal: true } },
    });
  }

  it("waits for that person, whoever else decides on it, an admin too", async () => {
    const id = await draft(asker);
    for (const operation of ["approval.approve", "approval.reject"]) {
      await expect(
        invokeByName(operation, { actionIds: [id] }, context(admin)),
      ).rejects.toMatchObject({ code: "forbidden", details: { actionId: id } });
      expect(await statusOf(id)).toBe("pending");
    }
    await reject(asker, id);
    expect(await statusOf(id)).toBe("rejected");
  });
  it("is that person's to reject when somebody else asked for it", async () => {
    const id = await draft(desk);
    await expect(reject(admin, id)).rejects.toMatchObject({ details: { reason: "mailbox_owner" } });
    await reject(desk, id);
    expect(await statusOf(id)).toBe("rejected");
  });
});
