// The integration host (stage 6 AC1, ADR 0050, ADR 0110) against the fake gatekeeper and its fake
// OAuth provider: the connect flow end to end (ticket + nonce handoff), facets the host owns and
// recreates after a restart, outbound items through the approval queue, hooks, and sync with
// restricted reads that are never written anywhere.

import { type ActingUser, invokeByName, PendingApprovalError } from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionsOf } from "../src/connections/client.ts";
import { fakeProviderStub } from "../src/connections/modules/fake.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import Runner, { extensionHost } from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, createMember, db, unique } from "./helpers.ts";
import { drainJobs } from "./jobs.ts";

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);

let admin: ActingUser;
let member: ActingUser;

function as(user: ActingUser, extra: Record<string, unknown> = {}) {
  return {
    actor: "human" as const,
    user,
    origin: { surface: "ui" as const },
    db,
    integrations,
    blobs: blobStore(env),
    ...extra,
  };
}

function op<T>(
  user: ActingUser,
  name: string,
  input: unknown,
  extra: Record<string, unknown> = {},
) {
  return invokeByName(name, input, as(user, extra)) as Promise<T>;
}

/** Plays the popup: the fake provider's consent page, then its handoff page's ticket. */
async function consent(url: string, address: string): Promise<string> {
  const page = await runner.gatekeeperFetch("fake", new Request(`http://crm.test${url}`));
  expect(page.status).toBe(200);
  expect(await page.text()).toContain("Fake provider");
  const done = await runner.gatekeeperFetch(
    "fake",
    new Request(`http://crm.test${url}`, {
      method: "POST",
      body: new URLSearchParams({ address }),
    }),
  );
  const html = await done.text();
  const match = /var ticket = "([^"]+)";\s*var target = "([^"]+)"/.exec(html);
  expect(match?.[2]).toBe("http://crm.test");
  return match?.[1] ?? "";
}

interface ConnectionView {
  id: string;
  status: string;
  accountLabel: string | null;
  resources: { key: string; bindingName: string; url: string }[];
  pendingOutbound: number;
  sync: Record<string, unknown>;
}

async function connect(owner: ActingUser, address: string, scope: "personal" | "org" = "personal") {
  const created = await op<{ connection: ConnectionView; connect: { url: string; nonce: string } }>(
    owner,
    "connection.create",
    { vendor: "fake", scope, sharingLevel: "full" },
  );
  expect(created.connection.status).toBe("connecting");
  const ticket = await consent(created.connect.url, address);
  const done = await op<{ connection: ConnectionView }>(owner, "connection.completeConnect", {
    connectionId: created.connection.id,
    ticket,
    nonce: created.connect.nonce,
  });
  return done.connection;
}

async function bind(owner: ActingUser, id: string, url: string) {
  return (await op<{ resource: { key: string } }>(owner, "connection.bindResource", { id, url }))
    .resource.key;
}

beforeAll(async () => {
  admin = await createAdmin();
  member = await createMember();
  await op(admin, "integration.setVendor", { vendor: "fake", enabled: true });
});

let address: string;
beforeEach(() => {
  address = `${unique("ada")}@fake.test`;
});

describe("catalogue and admin enablement", () => {
  it("lists the shipped gatekeepers and which are deployed and enabled", async () => {
    const { items } = await op<{
      items: { vendor: string; enabled: boolean; available: boolean }[];
    }>(member, "integration.catalogue", {});
    expect(items.find((i) => i.vendor === "fake")).toMatchObject({
      enabled: true,
      available: true,
    });
    expect(items.find((i) => i.vendor === "google")).toMatchObject({ available: false });
    await expect(
      op(member, "integration.setVendor", { vendor: "google", enabled: true }),
    ).rejects.toThrow(/role/);
    await expect(
      op(member, "connection.create", { vendor: "google", scope: "personal" }),
    ).rejects.toThrow(/not enabled/);
    await expect(op(member, "connection.create", { vendor: "fake", scope: "org" })).rejects.toThrow(
      /Only admins/,
    );
  });
});

describe("connect flow", () => {
  it("connects end to end: popup, consent, handoff ticket, redeem with the popup's nonce", async () => {
    const connection = await connect(member, address);
    expect(connection).toMatchObject({ status: "active", accountLabel: address });
  });

  it("refuses a ticket redeemed by another user or with another nonce, and revokes the account", async () => {
    const created = await op<{
      connection: ConnectionView;
      connect: { url: string; nonce: string };
    }>(member, "connection.create", { vendor: "fake", scope: "personal" });
    const ticket = await consent(created.connect.url, address);
    // Another user (an attacker who started the flow and phished the victim's browser) cannot.
    await expect(
      op(admin, "connection.completeConnect", {
        connectionId: created.connection.id,
        ticket,
        nonce: created.connect.nonce,
      }),
    ).rejects.toThrow(/started/);
    await expect(
      op(member, "connection.completeConnect", {
        connectionId: created.connection.id,
        ticket,
        nonce: "not-the-popups-nonce",
      }),
    ).rejects.toThrow(/not for this window/);
    // The staged account was revoked: the flow must start again.
    await expect(
      op(member, "connection.completeConnect", {
        connectionId: created.connection.id,
        ticket,
        nonce: created.connect.nonce,
      }),
    ).rejects.toThrow(/No connect flow/);
  });

  it("a connect link works once", async () => {
    const created = await op<{ connect: { url: string } }>(member, "connection.create", {
      vendor: "fake",
      scope: "personal",
    });
    await consent(created.connect.url, address);
    const again = await runner.gatekeeperFetch(
      "fake",
      new Request(`http://crm.test${created.connect.url}`),
    );
    expect(again.status).toBe(410);
  });
});

describe("the host owns facets", () => {
  it("creates facets per resource and keeps account, class and hook stubs across restarts", async () => {
    const connection = await connect(member, address);
    const mailbox = await bind(member, connection.id, `fake://mailbox/${address}`);
    const outbox = await bind(member, connection.id, `fake://outbox/${address}`);
    const view = await op<ConnectionView>(member, "connection.get", { id: connection.id });
    expect(view.resources.map((r) => r.bindingName).sort()).toEqual(["MAILBOX", "OUTBOX"]);
    // A resource of another mailbox is refused by the gatekeeper.
    await expect(bind(member, connection.id, "fake://mailbox/someone@else.test")).rejects.toThrow();

    await fakeProviderStub(env, address).putMessage({
      id: "m1",
      messageId: "<m1@fake.test>",
      from: { email: "x@ext.test" },
      to: [{ email: address }],
      subject: "Hello there",
      text: "Hi",
      sentAt: new Date().toISOString(),
    });
    const before = await op<{ value: { subject: string }[] }>(member, "integration.call", {
      connectionId: connection.id,
      resource: "MAILBOX",
      method: "searchMessages",
      args: ["hello"],
    });
    expect(before.value.map((m) => m.subject)).toEqual(["Hello there"]);

    // Nothing is held between calls: each call reads the connection's rows again.
    const after = await op<{ value: unknown[] }>(member, "integration.call", {
      connectionId: connection.id,
      resource: mailbox,
      method: "searchMessages",
      args: ["hello"],
    });
    expect(after.value).toHaveLength(1);
    const types = await op<{ types: string }>(member, "integration.types", {
      connectionId: connection.id,
      resource: outbox,
    });
    expect(types.types).toContain("FakeOutboxSession");
  });

  it("personal connections are only for their owner's actors", async () => {
    const connection = await connect(member, address);
    await bind(member, connection.id, `fake://mailbox/${address}`);
    await expect(
      op(admin, "integration.call", {
        connectionId: connection.id,
        resource: "MAILBOX",
        method: "searchMessages",
        args: ["x"],
      }),
    ).rejects.toThrow(/belongs to another user/);
  });

  it("refuses restricted reads to anyone but the owner, even on an org connection", async () => {
    const connection = await connect(admin, address, "org");
    await bind(admin, connection.id, `fake://mailbox/${address}`);
    await fakeProviderStub(env, address).putMessage({
      id: "secret",
      messageId: "<secret@fake.test>",
      from: { email: "x@ext.test" },
      to: [{ email: address }],
      subject: "Restricted",
      text: "Do not share",
      sentAt: new Date().toISOString(),
      restricted: true,
    });
    const call = (user: ActingUser) =>
      op(user, "integration.call", {
        connectionId: connection.id,
        resource: "MAILBOX",
        method: "getMessage",
        args: ["secret"],
      });
    await expect(call(member)).rejects.toThrow(/restricted/);
    await expect(call(admin)).resolves.toMatchObject({ value: { subject: "Restricted" } });
  });
});

describe("outbound through the host", () => {
  it("an MCP send waits in the approvals inbox, then applies on its facet in order", async () => {
    const connection = await connect(member, address);
    await bind(member, connection.id, `fake://outbox/${address}`);
    const mcp = { actor: "mcp", origin: { surface: "mcp", sessionId: `cap_${unique("s")}` } };
    const send = (subject: string) =>
      op<{
        value: { id: number; status: string };
        pending: { actionId: string; changeSetId: string }[];
      }>(
        member,
        "integration.call",
        {
          connectionId: connection.id,
          resource: "OUTBOX",
          method: "send",
          args: [{ to: ["ada@ext.test"], subject, text: "Hi Ada" }],
        },
        mcp,
      );
    const first = await send("First");
    const second = await send("Second");
    expect(first.value).toMatchObject({ id: 1, status: "pending" });
    expect(first.pending).toHaveLength(1);
    expect(second.pending[0]?.changeSetId).toBe(first.pending[0]?.changeSetId);
    expect(
      (await op<ConnectionView>(member, "connection.get", { id: connection.id })).pendingOutbound,
    ).toBe(2);
    expect(await fakeProviderStub(env, address).sent()).toEqual([]);

    await op(admin, "approval.approve", { changeSetId: first.pending[0]?.changeSetId });
    expect((await fakeProviderStub(env, address).sent()).map((s) => s.subject)).toEqual([
      "First",
      "Second",
    ]);
  });

  it("an admin-enabled auto-approvable kind applies at once; a rejected one is dropped", async () => {
    const connection = await connect(member, address);
    await bind(member, connection.id, `fake://outbox/${address}`);
    const mcp = { actor: "mcp", origin: { surface: "mcp", sessionId: `cap_${unique("s")}` } };
    const send = (subject: string, internal: boolean) =>
      op<{ value: { id: number }; pending: { actionId: string }[]; applied: unknown[] }>(
        member,
        "integration.call",
        {
          connectionId: connection.id,
          resource: "OUTBOX",
          method: "send",
          args: [{ to: ["colleague@fake.test"], subject, text: ".", internal }],
        },
        mcp,
      );
    const queued = await send("Internal 1", true);
    expect(queued.pending).toHaveLength(1);
    await op(admin, "approval.reject", { actionIds: [queued.pending[0]?.actionId] });
    await op(admin, "outbound.setAutoApprove", { tag: "fake.internal", enabled: true });
    const auto = await send("Internal 2", true);
    expect(auto.pending).toEqual([]);
    expect(auto.applied).toHaveLength(1);
    expect((await fakeProviderStub(env, address).sent()).map((s) => s.subject)).toEqual([
      "Internal 2",
    ]);
    await op(admin, "outbound.setAutoApprove", { tag: "fake.internal", enabled: false });
  });
});

describe("sync", () => {
  async function syncedConnection(owner: ActingUser, sharing: "full" | "metadata" = "full") {
    const connection = await connect(owner, address);
    if (sharing !== "full") {
      await op(owner, "connection.update", { id: connection.id, sharingLevel: sharing });
    }
    const mailbox = await bind(owner, connection.id, `fake://mailbox/${address}`);
    const calendar = await bind(owner, connection.id, `fake://calendar/${address}`);
    return { connection, mailbox, calendar };
  }

  it("backfills 90 days, writes bodies to R2, drops restricted reads, and follows hooks", async () => {
    const ext = `${unique("ext")}.org`;
    await op(admin, "person.create", { displayName: "Ada", emails: [{ email: `ada@${ext}` }] });
    const provider = fakeProviderStub(env, address);
    const day = 86_400_000;
    const message = (id: string, ageDays: number, extra: Record<string, unknown> = {}) =>
      provider.putMessage({
        id,
        messageId: `<${id}.${ext}@mail.test>`,
        from: { email: `ada@${ext}`, name: "Ada" },
        to: [{ email: address }],
        subject: `About ${id}`,
        text: `Body of ${id}`,
        sentAt: new Date(Date.now() - ageDays * day).toISOString(),
        ...extra,
      });
    await message("recent", 3);
    await message("old", 120);
    await message("secret", 2, {
      subject: "Restricted plans",
      text: "classified",
      restricted: true,
    });

    const { connection, mailbox, calendar } = await syncedConnection(member);
    await op(member, "connection.setSync", {
      id: connection.id,
      mail: mailbox,
      calendar,
      backfillDays: 90,
    });
    await op(member, "connection.syncNow", { id: connection.id });

    const rows = await rawSql.all<{ id: string; subject: string; body: string; body_ref: string }>(
      "SELECT id, subject, body, body_ref FROM core_activity WHERE external_key LIKE ? ORDER BY subject",
      `email:%.${ext}@mail.test`,
    );
    // Inside the window only, and never the restricted one.
    expect(rows.map((r) => r.subject)).toEqual(["About recent"]);
    const body = await op<{ body: string; full: boolean }>(member, "activity.getBody", {
      id: rows[0]?.id,
    });
    expect(body).toMatchObject({ body: "Body of recent", full: true });

    // The restricted read reached nothing: the database (activities, sync items, suggestions, events),
    // the search index, or R2.
    for (const sql of [
      "SELECT count(*) AS n FROM core_activity WHERE subject LIKE '%Restricted plans%' OR body LIKE '%classified%'",
      "SELECT count(*) AS n FROM core_sync_item WHERE provider_id = 'secret' OR external_key LIKE '%secret.%'",
      "SELECT count(*) AS n FROM core_search_docs WHERE title LIKE '%Restricted plans%' OR body LIKE '%classified%'",
      "SELECT count(*) AS n FROM core_integration_event WHERE CAST(payload AS text) LIKE '%classified%' OR CAST(payload AS text) LIKE '%Restricted plans%'",
      "SELECT count(*) AS n FROM core_audit WHERE CAST(input AS text) LIKE '%Restricted plans%' OR CAST(input AS text) LIKE '%classified%'",
    ]) {
      expect((await rawSql.first<{ n: number }>(sql))?.n, sql).toBe(0);
    }
    const objects = await env.BLOBS.list();
    for (const object of objects.objects) {
      expect(await (await env.BLOBS.get(object.key))?.text()).not.toContain("classified");
    }
    const state = await op<ConnectionView>(member, "connection.get", { id: connection.id });
    expect(state.sync).toMatchObject({ status: { mail: { restrictedSkipped: 1 } } });

    // The host subscribed a hook: a new message pushes, and the next pass picks it up.
    expect(await provider.hookCount()).toBeGreaterThanOrEqual(1);
    await message("pushed", 0);
    await op(member, "connection.syncNow", { id: connection.id });
    const pushed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_activity WHERE external_key = ?",
      `email:pushed.${ext}@mail.test`,
    );
    expect(pushed?.n).toBe(1);

    // A delete in the mailbox propagates.
    await provider.deleteMessage("recent");
    await op(member, "connection.syncNow", { id: connection.id });
    const gone = await rawSql.first<{ deleted_at: string | null }>(
      "SELECT deleted_at FROM core_activity WHERE id = ?",
      rows[0]?.id,
    );
    expect(gone?.deleted_at).not.toBeNull();
    expect(await env.BLOBS.get(rows[0]?.body_ref ?? "")).toBeNull();
  });

  it("propagates deletes a provider reports only by no longer listing them", async () => {
    const ext = `${unique("ext")}.org`;
    await op(admin, "person.create", { displayName: "Ada", emails: [{ email: `ada@${ext}` }] });
    const provider = fakeProviderStub(env, address);
    await provider.putMessage({
      id: "quiet",
      messageId: `<quiet.${ext}@mail.test>`,
      from: { email: `ada@${ext}` },
      to: [{ email: address }],
      subject: "Soon gone",
      text: "x",
      sentAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    });
    const { connection, mailbox } = await syncedConnection(member);
    // A short window: one reconciliation pass covers it.
    await op(member, "connection.setSync", {
      id: connection.id,
      mail: mailbox,
      calendar: null,
      backfillDays: 5,
    });
    await op(member, "connection.syncNow", { id: connection.id });
    const key = `email:quiet.${ext}@mail.test`;
    const live = () =>
      rawSql.first<{ deleted_at: string | null }>(
        "SELECT deleted_at FROM core_activity WHERE external_key = ?",
        key,
      );
    expect((await live())?.deleted_at).toBeNull();
    // Gone from the mailbox with no change recorded (like Gmail or Outlook without a feed).
    await provider.dropMessage("quiet");
    await op(member, "connection.syncNow", { id: connection.id });
    expect((await live())?.deleted_at).not.toBeNull();
  });

  it("syncs meetings from the calendar", async () => {
    const ext = `${unique("ext")}.org`;
    await op(admin, "organisation.create", { name: "Ext", domains: [{ domain: ext }] });
    await fakeProviderStub(env, address).putEvent({
      id: "e1",
      uid: `e1.${ext}@cal.test`,
      title: "Intro call",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      attendees: [{ email: `bo@${ext}` }, { email: address }],
    });
    const { connection, calendar } = await syncedConnection(member, "metadata");
    await op(member, "connection.setSync", { id: connection.id, mail: null, calendar });
    await op(member, "connection.syncNow", { id: connection.id });
    const row = await rawSql.first(
      "SELECT type, subject, disclosure FROM core_activity WHERE external_key = ?",
      `ical:e1.${ext}@cal.test`,
    );
    expect(row).toMatchObject({ type: "meeting", subject: "Intro call", disclosure: "metadata" });
  });

  it("an expired connection stops polling with no wake-up left, and carries on once restored", async () => {
    const { connection, mailbox } = await syncedConnection(member);
    await op(member, "connection.setSync", { id: connection.id, mail: mailbox, calendar: null });
    await op(member, "connection.syncNow", { id: connection.id });
    const process = connectionsOf(env);
    const scope = jobScopeOf(env);
    const wakeUp = () =>
      rawSql.first<{ due_at: string }>(
        "SELECT due_at FROM core_jobs WHERE kind = 'connection-wake' AND key = ? AND state = 'waiting'",
        connection.id,
      );
    const lastRun = async () => {
      const row = await rawSql.first<{ value: unknown }>(
        "SELECT value FROM core_connection_state WHERE connection_id = ? AND part = 'meta' AND key = 'sync'",
        connection.id,
      );
      return (jsonColumn(row?.value) as { mail?: { lastRunAt?: string } } | null)?.mail?.lastRunAt;
    };
    const wakeNow = async () => {
      await rawSql.run(
        "UPDATE core_jobs SET due_at = now() WHERE kind = 'connection-wake' AND key = ? AND state = 'waiting'",
        connection.id,
      );
      await drainJobs();
    };
    expect(await wakeUp()).not.toBeNull();

    // The provider says the credentials expired: the next pass pulls nothing and leaves no
    // wake-up, so the connection is not woken every 15 minutes to fail.
    await process?.credentialsChanged?.({ connectionId: connection.id, state: "expired" }, scope);
    const before = await lastRun();
    await wakeNow();
    expect(await wakeUp()).toBeNull();
    expect(await lastRun()).toBe(before);

    // Restored: the loop starts again within seconds and re-arms after its pass.
    await process?.credentialsChanged?.({ connectionId: connection.id, state: "restored" }, scope);
    const soon = await wakeUp();
    expect(soon).not.toBeNull();
    expect(Date.parse(String(soon?.due_at))).toBeLessThanOrEqual(Date.now() + 5_000);
    await wakeNow();
    expect(await lastRun()).not.toBe(before);
    expect(await wakeUp()).not.toBeNull();
  });

  it("disconnect revokes the account and stops the host", async () => {
    const connection = await connect(member, address);
    await op(member, "connection.disconnect", { id: connection.id });
    const view = await op<ConnectionView>(member, "connection.list", {
      includeDisconnected: true,
    }).then((r) =>
      (r as unknown as { items: ConnectionView[] }).items.find((c) => c.id === connection.id),
    );
    expect(view?.status).toBe("disconnected");
    await expect(
      op(member, "integration.call", {
        connectionId: connection.id,
        resource: "MAILBOX",
        method: "searchMessages",
        args: [""],
      }),
    ).rejects.toThrow(/disconnected/);
  });
});

describe("inbound webhooks (the real webhook gatekeeper)", () => {
  async function sign(secret: string, body: string): Promise<string> {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
    return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  it("rejects bad signatures and records verified deliveries as typed events", async () => {
    await op(admin, "integration.setVendor", { vendor: "webhook", enabled: true });
    const created = await op<{ connection: ConnectionView; connect: null }>(
      admin,
      "connection.create",
      {
        vendor: "webhook",
        scope: "org",
      },
    );
    expect(created.connection.status).toBe("active");
    const id = created.connection.id;
    const endpointId = unique("billing").toLowerCase().slice(0, 30);
    const configured = await op<{ value: { secret: string } }>(admin, "connection.configure", {
      id,
      pattern: "webhook://endpoint/:endpointId",
      method: "configure",
      args: [{ endpointId, scheme: "hmac-sha256" }],
    });
    const secret = configured.value.secret;
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    await bind(admin, id, `webhook://endpoint/${endpointId}`);

    const post = async (body: string, signature: string) =>
      runner.gatekeeperFetch(
        "webhook",
        new Request(`http://crm.test/gatekeeper/webhook/in/${endpointId}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-webhook-signature": `sha256=${signature}`,
            "x-webhook-event": "invoice.paid",
          },
          body,
        }),
      );
    const body = JSON.stringify({ id: "evt_1", amount: 42 });
    expect((await post(body, await sign("wrong-secret", body))).status).toBe(401);
    const accepted = await post(body, await sign(secret, body));
    expect(accepted.status).toBe(200);
    const { id: eventId } = (await accepted.json()) as { id: string };
    // Stored with its id, in one transaction with the job that delivers it (stage 73 step 3).
    expect(
      await rawSql.first(
        "SELECT type, delivered_at FROM core_connection_event WHERE connection_id = ? AND event_id = ?",
        id,
        eventId,
      ),
    ).toMatchObject({ type: "invoice.paid", delivered_at: null });
    await drainJobs();

    const events = async () =>
      (
        await op<{ items: { type: string; payload: { payload: { amount: number } } }[] }>(
          admin,
          "integrationEvent.list",
          { source: "webhook", connectionId: id },
        )
      ).items;
    await vi.waitFor(async () => expect(await events()).toHaveLength(1), { timeout: 10_000 });
    expect((await events())[0]).toMatchObject({
      type: "invoice.paid",
      payload: { payload: { amount: 42 } },
    });

    // The provider sends it again (no webhook id, so its body's signature repeats): with a
    // provider id it is acknowledged and stored once, and delivery applies once.
    const again = JSON.stringify({ id: "evt_2", amount: 7 });
    const twice = async () =>
      runner.gatekeeperFetch(
        "webhook",
        new Request(`http://crm.test/gatekeeper/webhook/in/${endpointId}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-webhook-signature": `sha256=${await sign(secret, again)}`,
            "x-webhook-event": "invoice.paid",
            "x-webhook-id": "evt_2",
          },
          body: again,
        }),
      );
    expect(await (await twice()).json()).toEqual({ ok: true, id: "evt_2" });
    expect(await (await twice()).json()).toEqual({ ok: true, id: "evt_2", duplicate: true });
    await drainJobs();
    expect(await events()).toHaveLength(2);
    expect(
      await rawSql.first(
        "SELECT count(*)::int AS n FROM core_connection_event WHERE connection_id = ? AND delivered_at IS NULL",
        id,
      ),
    ).toEqual({ n: 0 });
  });

  // Issue #921: a configurator method can save a connection's secret, so configure is a write.
  it("audits saving an endpoint's secret as a write and keeps no argument", async () => {
    await op(admin, "integration.setVendor", { vendor: "webhook", enabled: true });
    const created = await op<{ connection: ConnectionView }>(admin, "connection.create", {
      vendor: "webhook",
      scope: "org",
    });
    const id = created.connection.id;
    const endpointId = unique("keys").toLowerCase().slice(0, 30);
    const input = {
      id,
      pattern: "webhook://endpoint/:endpointId",
      method: "configure",
      args: [{ endpointId, scheme: "hmac-sha256" }],
    };
    await op(admin, "connection.configure", input);
    const row = await rawSql.first<{ risk: string; input: unknown; result: unknown }>(
      "SELECT risk, input, result FROM core_audit WHERE operation = 'connection.configure' AND CAST(input AS text) LIKE ?",
      `%${id}%`,
    );
    expect(row?.risk).toBe("write");
    const audited = jsonColumn(row?.input) as Record<string, unknown>;
    expect(audited.args).toBe("[redacted]");
    expect(JSON.stringify(audited)).not.toContain(endpointId);
    expect(jsonColumn(row?.result)).toEqual({ connection: id, method: "configure" });
  });

  // A waiting call keeps its whole input, and this one's may be a key: it is refused, not queued.
  it("refuses a held change of keys and stores none of its arguments; the picker's reads go on", async () => {
    await op(admin, "integration.setVendor", { vendor: "webhook", enabled: true });
    const created = await op<{ connection: ConnectionView }>(admin, "connection.create", {
      vendor: "webhook",
      scope: "org",
    });
    const id = created.connection.id;
    const pattern = "webhook://endpoint/:endpointId";
    const endpointId = unique("held").toLowerCase().slice(0, 30);
    const secret = `${unique("key")}0123456789abcdef0123456789abcdef`;
    const floor = { human: { write: "review" } };
    const input = {
      id,
      pattern,
      method: "configure",
      args: [{ endpointId, scheme: "hmac-sha256", secret }],
    };
    for (const preset of ["cautious", "balanced", "autonomous"] as const) {
      await setPreset(preset);
      const refused = await op(admin, "connection.configure", input, { floor }).then(
        () => undefined,
        (error: unknown) => error as { code?: string; details?: unknown; message?: string },
      );
      expect(refused, preset).not.toBeInstanceOf(PendingApprovalError);
      expect(refused?.code, preset).toBe("denied");
      expect(refused?.details).toMatchObject({ rule: "never_queued" });
      expect(refused?.message).not.toContain(secret);
    }
    await setPreset("balanced");

    // Nothing waits, and no row a held call writes (a pending action, the audit) holds an argument.
    expect(
      await rawSql.first<{ n: number }>(
        "SELECT COUNT(*) AS n FROM core_pending_action WHERE operation = 'connection.configure' AND CAST(input AS text) LIKE ?",
        `%${id}%`,
      ),
    ).toEqual({ n: 0 });
    for (const table of ["core_pending_action", "core_audit"]) {
      for (const argument of [secret, endpointId]) {
        expect(
          await rawSql.first<{ n: number }>(
            `SELECT COUNT(*) AS n FROM ${table} AS t WHERE CAST(row_to_json(t) AS text) LIKE ?`,
            `%${argument}%`,
          ),
          `${table} holds ${argument === secret ? "the secret" : "the endpoint's id"}`,
        ).toEqual({ n: 0 });
      }
    }
    const denied = await rawSql.first<{ outcome: string; input: unknown }>(
      "SELECT outcome, input FROM core_audit WHERE operation = 'connection.configure' AND outcome = 'denied' AND CAST(input AS text) LIKE ?",
      `%${id}%`,
    );
    expect((jsonColumn(denied?.input) as Record<string, unknown>).args).toBe("[redacted]");

    // The secret was not set, and the picker's reads still answer under the same hold.
    const status = await op<{ value: { configured: boolean } }>(
      admin,
      "connection.configureRead",
      { id, pattern, method: "status", args: [endpointId] },
      { floor },
    );
    expect(status.value.configured).toBe(false);
    const types = await op<{ items: { urlPattern: string; reads: string[] }[] }>(
      admin,
      "connection.resourceTypes",
      { id },
      { floor },
    );
    expect(types.items.find((t) => t.urlPattern === pattern)?.reads).toEqual([
      "resourceUrl",
      "status",
    ]);

    // A read never saves: the method that sets the secret is refused there, floor or none.
    await expect(op(admin, "connection.configureRead", input)).rejects.toThrow(/only reads/);
    const after = await op<{ value: { configured: boolean } }>(admin, "connection.configureRead", {
      id,
      pattern,
      method: "status",
      args: [endpointId],
    });
    expect(after.value.configured).toBe(false);
  });
});

describe("codemode:<gatekeeper>", () => {
  it("a Code Mode script lists connections and sends through the outbox under the gate", async () => {
    const connection = await connect(admin, address);
    await bind(admin, connection.id, `fake://outbox/${address}`);
    const result = (await invokeByName(
      "code.run",
      {
        code: `import { connections, call } from "codemode:fake";
export default async function () {
  const mine = await connections();
  const target = mine.find((c) => c.id === ${JSON.stringify(connection.id)});
  const sent = await call(target.id, "OUTBOX", "send", { to: ["ada@ext.test"], subject: "From a script", text: "Hi" });
  return { count: mine.length, sent };
}`,
      },
      as(admin, {
        actor: "mcp",
        origin: {
          surface: "mcp",
          clientId: "t",
          clientName: "Test",
          sessionId: `cap_${unique("s")}`,
        },
        extensionHost: (await import("../src/runner.ts")).extensionHost(env),
      }),
    )) as {
      ok: boolean;
      value: { sent: { value: { status: string }; pending: unknown[] } };
      error?: unknown;
    };
    expect(result.error).toBeUndefined();
    expect(result.value.sent.value.status).toBe("pending");
    expect(result.value.sent.pending).toHaveLength(1);
    expect(await fakeProviderStub(env, address).sent()).toEqual([]);
  });

  it("refuses unknown modules and connections of another gatekeeper", async () => {
    const connection = await connect(admin, address);
    const run = (code: string) =>
      invokeByName(
        "code.run",
        { code },
        as(admin, {
          actor: "mcp",
          origin: { surface: "mcp", sessionId: `cap_${unique("s")}` },
          extensionHost: extensionHost(env),
        }),
      ) as Promise<{ ok: boolean; error?: { code: string; message: string } }>;
    const unknown = await run(`import x from "codemode:nope"; export default x;`);
    expect(JSON.stringify(unknown)).toMatch(/may import only/);
    const other = await run(
      `import { call } from "codemode:webhook"; export default () => call(${JSON.stringify(connection.id)}, "OUTBOX", "send", {});`,
    );
    expect(other.ok).toBe(false);
    expect(JSON.stringify(other)).toMatch(/No usable webhook connection/);
    // A gatekeeper the host does not offer (no calendar settings here) is refused before any
    // connection is read (stage 73 step 7).
    const unoffered = await run(
      `import { call } from "codemode:google"; export default () => call(${JSON.stringify(connection.id)}, "OUTBOX", "send", {});`,
    );
    expect(unoffered.ok).toBe(false);
    expect(JSON.stringify(unoffered)).toMatch(/codemode:google is not available/);
    expect(PendingApprovalError).toBeDefined();
  });

  it("carries the person's own words to outbound.message, so a script's recipients are checked", async () => {
    // The judge on for this test only: a key, the placement switched on, and TypeSafe stubbed. It
    // answers every part "fine" and the recipients "someone else", so the stored check shows
    // whether the recipients were checked at all.
    const settings = env as unknown as Record<string, string | undefined>;
    const saved = { key: settings.TYPESAFE_API_KEY, placements: settings.JUDGE_PLACEMENTS };
    settings.TYPESAFE_API_KEY = "test-typesafe-key";
    settings.JUDGE_PLACEMENTS = JSON.stringify({ "outbound.message": true });
    const asked: unknown[] = [];
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith("https://api.typesafe.ai/")) return realFetch(input, init);
      const body = JSON.parse(String(init?.body)) as {
        state: { asked?: unknown };
        questions: Record<string, { criteria: Record<string, string> }>;
      };
      asked.push(body.state.asked);
      const answers = Object.fromEntries(
        Object.entries(body.questions).map(([id, q]) => {
          const labels = Object.keys(q.criteria);
          const pick = id === "recipients" ? "someone_else" : (labels[0] as string);
          return [
            id,
            {
              type: "choice",
              choice: pick,
              confidence: 1,
              probabilities: Object.fromEntries(labels.map((l) => [l, l === pick ? 1 : 0])),
            },
          ];
        }),
      );
      return Response.json({ model: "jev-1.14.0", answers, usage: { input_tokens: 900 } });
    });
    try {
      const connection = await connect(admin, address);
      await bind(admin, connection.id, `fake://outbox/${address}`);
      const send = (actor: "assistant" | "mcp", personsWords?: string) =>
        invokeByName(
          "code.run",
          {
            code: `import { call } from "codemode:fake";
export default () => call(${JSON.stringify(connection.id)}, "OUTBOX", "send", { to: ["ada@ext.test"], subject: "Hello", text: "Hi Ada, see you on Tuesday." });`,
          },
          as(admin, {
            actor,
            origin: { surface: actor === "mcp" ? "mcp" : "ui", sessionId: `cap_${unique("s")}` },
            extensionHost: extensionHost(env),
            ...(personsWords ? { personsWords } : {}),
          }),
        ) as Promise<{ ok: boolean; value: { value: { status: string } }; error?: unknown }>;
      const checkOf = async () => {
        const row = await rawSql.first<{ outbound_check: string | null }>(
          "SELECT outbound_check FROM core_pending_action WHERE connection_id = ? ORDER BY created_at DESC, id DESC LIMIT 1",
          connection.id,
        );
        return jsonColumn(row?.outbound_check ?? "null") as {
          recipientsChecked: boolean;
          findings: { kind: string }[];
        } | null;
      };

      // The assistant's script: the person's words reach the check, and its recipients are read.
      const words = "Email Sam at sam@ext.test to say hello";
      const fromAssistant = await send("assistant", words);
      expect(fromAssistant.error).toBeUndefined();
      expect(fromAssistant.value.value.status).toBe("pending");
      expect(asked.at(-1)).toBe(words);
      expect(await checkOf()).toMatchObject({
        recipientsChecked: true,
        findings: [expect.objectContaining({ kind: "recipients" })],
      });

      // An MCP client's script carries no words of the person: only its parts are checked.
      const fromMcp = await send("mcp");
      expect(fromMcp.error).toBeUndefined();
      expect(await checkOf()).toMatchObject({ recipientsChecked: false, findings: [] });
    } finally {
      vi.unstubAllGlobals();
      settings.TYPESAFE_API_KEY = saved.key;
      settings.JUDGE_PLACEMENTS = saved.placements;
      if (saved.key === undefined) delete settings.TYPESAFE_API_KEY;
      if (saved.placements === undefined) delete settings.JUDGE_PLACEMENTS;
    }
  });
});
