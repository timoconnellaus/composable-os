// A gift card's email as the host sends it (stage 155, ADR 2152): it holds the card's code, so it
// goes or it is refused. It is never held for approval, where staff would read the code.
import {
  type ActingUser,
  type InvocationContext,
  invokeByName,
  resolveChannelTarget,
  SYSTEM_USER,
} from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { fakeProviderStub } from "../src/connections/modules/fake.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { connectFake } from "./fake-connection.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";

const integrations = integrationRuntime(env);

function op<T>(
  user: ActingUser,
  name: string,
  input: unknown,
  extra: Partial<InvocationContext> = {},
) {
  const ctx: InvocationContext = {
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    integrations,
    blobs: blobStore(env),
    extensionHost: host,
    ...extra,
  };
  return invokeByName(name, input, ctx) as Promise<T>;
}

let admin: ActingUser;
let outbox: string;
let connectionId: string;
let target: { connectionId: string; resource: string };

const sentTo = async (to: string) =>
  (await fakeProviderStub(env, outbox).sent()).filter((m) => m.to.includes(to));

const CODE = "K7QM-ABCD-EFGH-JKMN";
/** A card's email; `typed` is what its buyer wrote. */
const email = (to: string, typed = "Happy birthday", code = CODE) => ({
  to: [to],
  subject: "Priya sent you a gift card for Kestrel Lane Gym",
  text: `"${typed}"\n\nYour code: ${code}`,
  idempotencyKey: `gift-card:${unique("k")}:1`,
});
const call = (
  message: ReturnType<typeof email>,
  purpose: "orders" | "gift-cards",
  method = "send",
) =>
  integrations.callAsHost?.({
    connectionId: target.connectionId,
    resource: target.resource,
    method,
    args: [message],
    purpose,
  });
const kept = (text: string) =>
  rawSql.first<{ n: number }>(
    "SELECT (SELECT count(*) FROM core_pending_action WHERE CAST(input AS text) LIKE ?) + (SELECT count(*) FROM core_audit WHERE CAST(input AS text) || coalesce(CAST(result AS text), '') || coalesce(CAST(error AS text), '') LIKE ?) AS n",
    `%${text}%`,
    `%${text}%`,
  );
// Reads as the id of a record still waiting to be made, which holds other emails.
const LOOKS_PENDING = `per_pending_${"0".repeat(26)}`;

beforeAll(async () => {
  await setPreset("balanced");
  admin = await createAdmin();
  await op(admin, "integration.setVendor", { vendor: "fake", enabled: true });
  outbox = `${unique("cards")}@example.com`;
  connectionId = await connectFake((name, input) => op(admin, name, input), outbox);
  await op(admin, "connection.bindResource", {
    id: connectionId,
    url: `fake://outbox/${encodeURIComponent(outbox)}`,
  });
  const resolved = await resolveChannelTarget(db.query, "email", connectionId);
  if ("problem" in resolved) throw new Error(resolved.problem);
  target = resolved.target;
});

describe("a gift card's email", () => {
  it("goes at once, as the system's, and its code is kept nowhere", async () => {
    const to = `${unique("sam")}@friends.example`;
    const result = await call(email(to), "gift-cards");
    expect(result).toMatchObject({ pending: [], applied: [{}] });
    expect(await sentTo(to)).toHaveLength(1);
    expect(Number((await kept(CODE))?.n)).toBe(0);
    const audit = await rawSql.first<{ user_id: string; origin: string }>(
      "SELECT user_id, origin FROM core_audit WHERE operation = 'integration.outbound' ORDER BY at DESC, id DESC",
    );
    expect(audit?.user_id).toBe(SYSTEM_USER.id);
    // A system origin: the check that reads an AI's messages never reads it.
    expect(jsonColumn(audit?.origin ?? "{}")).toMatchObject({ surface: "system" });
  });

  it("is never held, whatever its buyer typed; another of the host's emails would be", async () => {
    const other = `${unique("sam")}@friends.example`;
    const held = await call(email(other, LOOKS_PENDING, "HELD-ABCD-EFGH-JKMN"), "orders");
    expect(held?.pending).toHaveLength(1);
    expect(Number((await kept("HELD-ABCD-EFGH-JKMN"))?.n)).toBe(1);

    const to = `${unique("sam")}@friends.example`;
    const sent = await call(email(to, LOOKS_PENDING), "gift-cards");
    expect(sent).toMatchObject({ pending: [], applied: [{}] });
    expect(await sentTo(to)).toHaveLength(1);
    expect(Number((await kept(CODE))?.n)).toBe(0);
  });

  it("is one send: the queue does nothing else", async () => {
    await expect(
      call(email(`${unique("sam")}@friends.example`), "gift-cards", "listSent"),
    ).rejects.toThrow(/one send/);
  });
});
