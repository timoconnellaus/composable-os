// One yes for every automatic email (ADR 2511): the packs' automations that send email wait for a
// connection, routineMail.get names them, and automation.bindConnections gives the business's own
// address to the ones the admin was shown, each consent on record and each withdrawn on its own.

import {
  type ActingUser,
  type InvocationContext,
  jobsEventSink,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { createAdmin, createMember, db, run } from "./helpers.ts";
import { gymHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const sink = jobsEventSink(jobScopeOf(env));
let admin: ActingUser;
let mailbox: string;
const by = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: gymHost,
  events: sink,
  ...extra,
});
const waiting = async () =>
  (
    await run<{ unconnected: { id: string; label: string; extensionLabel: string }[] }>(
      "routineMail.get",
      {},
      by(admin),
    )
  ).unconnected;
const paused = async (id: string) =>
  (await run<{ pausedReason: string | null }>("automation.get", { id }, by(admin))).pausedReason;

beforeAll(async () => {
  admin = await createAdmin();
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, by(admin));
  }
  await refreshSchemaRegistry(db.query);
  await run("integration.setVendor", { vendor: "email-send", enabled: true }, by(admin));
  const made = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "email-send", scope: "org" },
    by(admin),
  );
  mailbox = made.connection.id;
  await run(
    "connection.bindResource",
    { id: mailbox, url: `email-send://sender/${encodeURIComponent("gym@example.com")}` },
    by(admin),
  );
}, 120_000);

it("connecting an address lets nothing use it: every email waiting is named, in people's words", async () => {
  const named = await waiting();
  expect(named).toContainEqual({
    id: "bookings.classCancelled",
    label: expect.stringMatching(/cancel/i),
    extensionLabel: "Bookings",
  });
  expect(named.some((a) => a.id.startsWith("memberships."))).toBe(true);
  expect(await paused("bookings.classCancelled")).toBe("Waiting for connections");
});

it("is an admin's own yes: staff, an assistant and an unknown automation are refused, and nothing is bound", async () => {
  const before = await waiting();
  const ids = before.map((a) => a.id);
  const ask = { connectionId: mailbox, ids };
  const member = await createMember();
  await expect(run("automation.bindConnections", ask, by(member))).rejects.toMatchObject({
    code: "forbidden",
  });
  await expect(
    run("automation.bindConnections", ask, by(admin, { actor: "mcp", origin: { surface: "mcp" } })),
  ).rejects.toThrow();
  await expect(
    run("automation.bindConnections", { ...ask, ids: [...ids, "bookings.nothing"] }, by(admin)),
  ).rejects.toMatchObject({ code: "not_found" });
  expect(await waiting()).toEqual(before);
});

it("gives the address to those the admin was shown, and no others", async () => {
  const named = await waiting();
  const left = "bookings.classReminder";
  const ids = named.map((a) => a.id).filter((id) => id !== left);
  const { bound } = await run<{ bound: string[] }>(
    "automation.bindConnections",
    { connectionId: mailbox, ids },
    by(admin),
  );
  expect(bound).toEqual([...ids].sort());
  expect((await waiting()).map((a) => a.id)).toEqual([left]);
  expect(await paused("bookings.classCancelled")).toBeNull();
  expect(await paused(left)).toBe("Waiting for connections");
  const consents = await db.query
    .selectFrom("core_automation_binding")
    .select(["automation_id", "connection_id", "bound_by"])
    .where("revoked_at", "is", null)
    .execute();
  expect(new Set(consents.map((c) => c.automation_id))).toEqual(new Set(ids));
  for (const consent of consents) {
    expect(consent).toMatchObject({ connection_id: mailbox, bound_by: admin.id });
  }
  // Asked again, as from a page left open: nothing more to give, and no second consent.
  await expect(
    run("automation.bindConnections", { connectionId: mailbox, ids }, by(admin)),
  ).resolves.toEqual({ bound: [] });
});

it("leaves one a person stopped alone, and one yes brings the rest back after the address was disconnected", async () => {
  await run(
    "automation.unbindConnection",
    { id: "bookings.classCancelled", slot: "mail" },
    by(admin),
  );
  await run("automation.disable", { id: "bookings.bookingConfirmed" }, by(admin));
  expect((await waiting()).map((a) => a.id)).toEqual(["bookings.classReminder"]);
  await run("connection.disconnect", { id: mailbox }, by(admin));
  const all = await waiting();
  expect(all.length).toBeGreaterThan(10);
  const stopped = ["bookings.bookingConfirmed", "bookings.classCancelled"];
  expect(all.map((a) => a.id).filter((id) => stopped.includes(id))).toEqual([]);
  const again = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "email-send", scope: "org" },
    by(admin),
  );
  await run(
    "connection.bindResource",
    {
      id: again.connection.id,
      url: `email-send://sender/${encodeURIComponent("new@example.com")}`,
    },
    by(admin),
  );
  await run(
    "automation.bindConnections",
    { connectionId: again.connection.id, ids: all.map((a) => a.id) },
    by(admin),
  );
  expect(await waiting()).toEqual([]);
  for (const { id } of all) expect(await paused(id)).toBeNull();
  for (const id of stopped) expect(await paused(id)).not.toBeNull();
});
