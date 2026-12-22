// The calendar gatekeepers in the connections process (stage 73 step 8, criterion 6): a staff
// calendar connected by OAuth (Google, then Microsoft), its events synced onto timelines, and a
// reconnect after the provider stopped accepting the account's tokens. Each runs through core's
// port end to end against a fake provider (calendar-fakes.ts): the consent page, the callback at
// /gatekeeper/<vendor>/callback, the handoff ticket, the configurator's calendar list, binding,
// sync and the agent's read.
import { type ActingUser, invokeByName } from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { inProcessConnections } from "../src/connections/gatekeepers.ts";
import {
  calendarGatekeeper,
  googleProvider,
  microsoftProvider,
} from "../src/connections/modules/calendar.ts";
import { fakeGatekeeper } from "../src/connections/modules/fake.ts";
import { ConnectionsProcess } from "../src/connections/process.ts";
import { newConnectionsKey, secretKey } from "../src/connections/seal.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { calendarVars, FakeCalendarProvider, type Vendor } from "./calendar-fakes.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, createMember, db, unique } from "./helpers.ts";

const fakes = {
  google: new FakeCalendarProvider("google"),
  microsoft: new FakeCalendarProvider("microsoft"),
};

/** The runner's environment with the calendar apps' settings and a process over the fakes. */
const calendarEnv = {
  ...(env as unknown as Record<string, unknown>),
  ...calendarVars("google"),
  ...calendarVars("microsoft"),
} as unknown as Env;
const process = new ConnectionsProcess({
  env: calendarEnv,
  key: await secretKey(newConnectionsKey()),
  gatekeepers: [
    fakeGatekeeper,
    calendarGatekeeper(googleProvider, { fetch: fakes.google.fetch }),
    calendarGatekeeper(microsoftProvider, { fetch: fakes.microsoft.fetch }),
  ],
  resolve: async () => calendarEnv,
});
(calendarEnv as unknown as Record<string, unknown>).CONNECTIONS = inProcessConnections(process);

const integrations = integrationRuntime(calendarEnv);
const runner = new Runner(executionContext(), calendarEnv);

let admin: ActingUser;
let member: ActingUser;

function op<T>(user: ActingUser, name: string, input: unknown) {
  return invokeByName(name, input, {
    actor: "human" as const,
    user,
    origin: { surface: "ui" as const },
    db,
    integrations,
    blobs: blobStore(calendarEnv),
  }) as Promise<T>;
}

interface ConnectionView {
  id: string;
  status: string;
  accountLabel: string | null;
  error: string | null;
}

/** The person's browser comes back from the consent page: the handoff page's ticket. */
async function callback(vendor: Vendor, back: string): Promise<{ status: number; ticket: string }> {
  const response = await runner.gatekeeperFetch(vendor, new Request(back));
  const html = await response.text();
  const ticket = /var ticket = "([^"]+)"/.exec(html)?.[1] ?? "";
  return { status: response.status, ticket };
}

async function connect(vendor: Vendor, owner: ActingUser, email: string) {
  const created = await op<{ connection: ConnectionView; connect: { url: string; nonce: string } }>(
    owner,
    "connection.create",
    { vendor, scope: "personal", sharingLevel: "full" },
  );
  const { ticket } = await callback(vendor, fakes[vendor].consent(created.connect.url, email));
  expect(ticket).not.toBe("");
  const done = await op<{ connection: ConnectionView }>(owner, "connection.completeConnect", {
    connectionId: created.connection.id,
    ticket,
    nonce: created.connect.nonce,
  });
  return done.connection;
}

async function view(owner: ActingUser, id: string): Promise<ConnectionView | undefined> {
  const { items } = await op<{ items: ConnectionView[] }>(owner, "connection.list", {
    includeDisconnected: true,
  });
  return items.find((c) => c.id === id);
}

async function meeting(uid: string) {
  return rawSql.first<{ subject: string; type: string }>(
    "SELECT type, subject FROM core_activity WHERE external_key = ?",
    `ical:${uid}`,
  );
}

/** A time `hours` ago. Sync reads windows up to now, so the events it syncs have begun. */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Sync for a week back, run until the backfill reached now (one window a pass). */
async function syncWeek(owner: ActingUser, id: string, calendar: string) {
  await op(owner, "connection.setSync", { id, mail: null, calendar, backfillDays: 7 });
  await op(owner, "connection.syncNow", { id });
  await op(owner, "connection.syncNow", { id });
}

beforeAll(async () => {
  admin = await createAdmin();
  member = await createMember();
  for (const vendor of ["google", "microsoft"] as const) {
    await op(admin, "integration.setVendor", { vendor, enabled: true });
  }
});

describe("offered only where the host has the provider's app", () => {
  it("is offered with its settings and not without them", async () => {
    expect(await process.availableVendors("single")).toEqual(
      expect.arrayContaining(["google", "microsoft"]),
    );
    const bare = new ConnectionsProcess({
      env: env as unknown as Env,
      key: await secretKey(newConnectionsKey()),
      gatekeepers: [calendarGatekeeper(googleProvider, { fetch: fakes.google.fetch })],
      resolve: async () => env as unknown as Env,
    });
    expect(await bare.availableVendors("single")).not.toContain("google");
  });
});

for (const vendor of ["google", "microsoft"] as const) {
  const fake = fakes[vendor];
  const uidOf = (id: string) => (vendor === "google" ? `google:${id}` : null);

  describe(`${vendor}: a staff calendar by OAuth`, () => {
    it("connects, binds a calendar, syncs its events and keeps private ones out", async () => {
      const email = `${unique("ada")}@${vendor}.test`;
      fake.account(email, [{ id: `team-${unique("c")}`, name: "Team" }]);
      const ext = `${unique("ext")}.org`;
      await op(admin, "organisation.create", { name: "Ext", domains: [{ domain: ext }] });
      fake.addEvent(email, {
        id: "intro",
        title: `Intro call ${vendor}`,
        start: ago(5),
        end: ago(4),
        organizer: email,
        attendees: [email, `bo@${ext}`],
        description: "Agenda: pricing",
      });
      fake.addEvent(email, {
        id: "doctor",
        title: "Doctor",
        start: ago(3),
        end: ago(2),
        private: true,
      });

      const connection = await connect(vendor, member, email);
      expect(connection).toMatchObject({ status: "active", accountLabel: email });

      // The tokens are sealed in the client's schema: no row holds one in the clear.
      const sealed = await rawSql.all<{ name: string; sealed: string }>(
        "SELECT name, sealed FROM core_connection_secret WHERE connection_id = ?",
        connection.id,
      );
      expect(sealed.map((r) => r.name)).toEqual(["account:tokens"]);
      expect(sealed[0]?.sealed).toMatch(/^v1\./);
      expect(sealed[0]?.sealed).not.toContain("access_token");

      // The picker lists the account's calendars, its own first.
      const pattern =
        vendor === "google"
          ? "https://calendar.google.com/calendar/:calendarId"
          : "https://outlook.office.com/calendar/:calendarId";
      const listed = await op<{ value: { value: string; title: string }[] }>(
        member,
        "connection.configureRead",
        { id: connection.id, pattern, method: "listCalendars", args: [""] },
      );
      expect(listed.value.map((o) => o.title)).toEqual([
        vendor === "google" ? email : "Calendar",
        "Team",
      ]);

      // The account's own calendar, by its alias.
      const own = vendor === "google" ? "primary" : "default";
      const base = pattern.replace(":calendarId", "");
      const bound = await op<{ resource: { key: string; url: string; title: string } }>(
        member,
        "connection.bindResource",
        { id: connection.id, url: `${base}${own}` },
      );
      expect(bound.resource.url).toBe(`${base}${encodeURIComponent(fake.ownCalendar(email))}`);

      await syncWeek(member, connection.id, bound.resource.key);
      const rows = await rawSql.all<{ subject: string; external_key: string }>(
        "SELECT subject, external_key FROM core_activity WHERE type = 'meeting' AND subject IN (?, 'Doctor', 'Private event')",
        `Intro call ${vendor}`,
      );
      expect(rows.map((r) => r.subject)).toEqual([`Intro call ${vendor}`]);
      const uid = uidOf("intro");
      if (uid) expect(await meeting(uid)).toMatchObject({ type: "meeting" });

      // An agent's read: one listing, private events without their details.
      const read = await op<{ value: { title?: string; subject?: string; private?: boolean }[] }>(
        member,
        "integration.call",
        {
          connectionId: connection.id,
          resource: "CALENDAR",
          method: "listEvents",
          args: [
            vendor === "google"
              ? { timeMin: ago(48), timeMax: ago(0) }
              : { start: ago(48), end: ago(0) },
          ],
        },
      );
      expect(read.value).toHaveLength(2);
      const hidden = read.value.find((e) => e.private);
      expect(hidden?.title ?? hidden?.subject ?? "Private event").not.toBe("Doctor");
      await expect(
        op(member, "integration.call", {
          connectionId: connection.id,
          resource: "CALENDAR",
          method: "listEvents",
          args: [
            vendor === "google"
              ? { timeMin: ago(24 * 400), timeMax: ago(0) }
              : { start: ago(24 * 400), end: ago(0) },
          ],
        }),
      ).rejects.toThrow(/366 days/);
      const types = await op<{ types: string }>(member, "integration.types", {
        connectionId: connection.id,
        resource: "CALENDAR",
      });
      expect(types.types).toContain(
        vendor === "google" ? "GoogleCalendarSession" : "OutlookCalendarSession",
      );
    });

    it("refreshes an expired access token without anyone noticing", async () => {
      const email = `${unique("cy")}@${vendor}.test`;
      fake.account(email);
      const connection = await connect(vendor, member, email);
      fake.expireAccess(email);
      const out = await op<{ value: { id: string }[] }>(member, "connection.configure", {
        id: connection.id,
        pattern: "x",
        method: "listCalendars",
        args: [""],
      });
      expect(out.value).toHaveLength(1);
      expect((await view(member, connection.id))?.status).toBe("active");
    });

    it("marks the connection expired when access is withdrawn, and a reconnect carries on", async () => {
      const email = `${unique("bo")}@${vendor}.test`;
      fake.account(email);
      const connection = await connect(vendor, member, email);
      const own =
        vendor === "google"
          ? "https://calendar.google.com/calendar/primary"
          : "https://outlook.office.com/calendar/default";
      const { resource } = await op<{ resource: { key: string } }>(
        member,
        "connection.bindResource",
        {
          id: connection.id,
          url: own,
        },
      );
      await syncWeek(member, connection.id, resource.key);

      fake.withdraw(email);
      const ext = `${unique("ext")}.org`;
      await op(admin, "organisation.create", { name: "Late Ext", domains: [{ domain: ext }] });
      const late = `Late booking ${unique("e")}`;
      fake.addEvent(email, {
        id: unique("late"),
        title: late,
        // Begun since the last pass: catch-up reads from where that pass ended.
        start: ago(0),
        end: ago(-0.5),
        attendees: [email, `cy@${ext}`],
      });
      await op(member, "connection.syncNow", { id: connection.id });
      expect(await view(member, connection.id)).toMatchObject({ status: "expired" });
      const state = await rawSql.first<{ value: unknown }>(
        "SELECT value FROM core_connection_state WHERE connection_id = ? AND part = 'meta' AND key = 'sync'",
        connection.id,
      );
      expect(
        (jsonColumn(state?.value) as { calendar?: { lastError?: string } }).calendar?.lastError,
      ).toMatch(/Reconnect/);

      // The owner reconnects as the same account; sync carries on with the new tokens.
      const { connect: again } = await op<{ connect: { url: string; nonce: string } }>(
        member,
        "connection.reconnect",
        { id: connection.id },
      );
      const { ticket } = await callback(vendor, fake.consent(again.url, email));
      const done = await op<{ connection: ConnectionView }>(member, "connection.completeConnect", {
        connectionId: connection.id,
        ticket,
        nonce: again.nonce,
      });
      expect(done.connection).toMatchObject({ status: "active", accountLabel: email });
      await op(member, "connection.syncNow", { id: connection.id });
      const synced = await rawSql.first<{ n: number }>(
        "SELECT count(*)::int AS n FROM core_activity WHERE subject = ?",
        late,
      );
      expect(synced?.n).toBe(1);
    });

    it("a refused consent, a forged state and a used link connect nothing", async () => {
      const created = await op<{
        connection: ConnectionView;
        connect: { url: string; nonce: string };
      }>(member, "connection.create", { vendor, scope: "personal" });
      expect((await callback(vendor, fake.refuse(created.connect.url))).status).toBe(400);
      const back = new URL(fake.consent(created.connect.url, `${unique("eve")}@${vendor}.test`));
      const forged = new URL(back);
      forged.searchParams.set("state", `${created.connection.id}.${"x".repeat(32)}`);
      expect((await callback(vendor, forged.toString())).status).toBe(410);
      const first = await callback(vendor, back.toString());
      expect(first.ticket).not.toBe("");
      expect((await callback(vendor, back.toString())).status).toBe(410);
    });

    it("disconnect forgets the tokens (and Google is told to revoke them)", async () => {
      const email = `${unique("di")}@${vendor}.test`;
      fake.account(email);
      const connection = await connect(vendor, member, email);
      await op(member, "connection.disconnect", { id: connection.id });
      const left = await rawSql.first<{ n: number }>(
        "SELECT count(*)::int AS n FROM core_connection_secret WHERE connection_id = ?",
        connection.id,
      );
      expect(left?.n).toBe(0);
      if (vendor === "google") expect(fake.revoked.length).toBeGreaterThan(0);
    });
  });
}
