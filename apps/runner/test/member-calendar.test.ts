// Stage 142 (ADR 2020) on the shipped packs: Programs, Bookings, Memberships and Ticketing in the
// real host and sandbox. A parent's own class, their child's class, their one to one and their
// ticket to an event come in one list, in the order they start and with the right names, whichever
// pack each is from; another member sees none of it; and what the business wrote on them for itself
// stays with the business.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, newCustomer, run, unique } from "./helpers.ts";
import { waitWithJobs } from "./jobs.ts";
import { gymHost, packFiles } from "./pack-files.ts";

const shippedHost: ExtensionHost = {
  ...gymHost,
  shipped: async () => [...(await gymHost.shipped()), { id: "ticketing", version: "0.1.0" }],
  commitShipped: (id) =>
    id === "ticketing"
      ? host.commit({
          id,
          files: packFiles("ticketing"),
          message: "Shipped ticketing 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : gymHost.commitShipped(id),
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const integrations = integrationRuntime(env);
let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;

/** A whole hour, `days` days on: the packs' clocks are the real one. */
const NEXT_HOUR = Math.ceil(Date.now() / HOUR) * HOUR;
const at = (days: number) => new Date(NEXT_HOUR + days * DAY);
const day = (date: Date) => date.toISOString().slice(0, 10);

interface Entry {
  kind: string;
  id: string;
  title: string;
  startsAt: string;
  timeZone: string;
  place: string | null;
  who: string | null;
  person: { id: string; self: boolean; name: string | null };
  state: string;
  section: string | null;
}
const calendar = async (who: CustomerPrincipal) =>
  run<{ entries: Entry[]; children: { id: string; name: string }[] }>(
    "me.calendar",
    { from: day(at(-1)), until: day(at(20)) },
    as(who),
  );

let parent: CustomerPrincipal;
let kid: string;
let kidName: string;
let coachName: string;
let serviceTitle: string;
let appointment: string;

async function klass(name: string, starts: Date) {
  const type = await create("bookings.classtype", { name });
  return create("bookings.class", {
    classType: type,
    startsAt: starts.toISOString(),
    endsAt: new Date(starts.getTime() + HOUR).toISOString(),
    timezone: "UTC",
    places: 10,
  });
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "ticketing"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );

  parent = (await newCustomer(staff(), "parent", { domain: "family.test" })).principal;
  kidName = unique("Leo");
  kid = (await run<{ id: string }>("person.create", { givenName: kidName }, staff())).id;
  await run("person.link.add", { guardianId: parent.personId, dependantId: kid }, staff());
  for (const personId of [parent.personId, kid]) {
    const passTypeId = await create("memberships.passtype", {
      title: unique("Pack "),
      price: 50,
      uses: 5,
      validDays: 60,
      status: "on_sale",
    });
    await run("x.memberships.givePass", { personId, passTypeId, reason: "Test" }, staff());
  }

  // Made out of order: the ticket, the one to one, the child's class, then the parent's own.
  const event = await create("ticketing.event", {
    name: "Handstand workshop",
    startsAt: at(9).toISOString(),
    endsAt: new Date(at(9).getTime() + 2 * HOUR).toISOString(),
    timezone: "UTC",
    venue: "Main hall",
    places: 20,
  });
  await run(
    "record.update",
    { object: "ticketing.event", id: event, values: { status: "on_sale" } },
    staff(),
  );
  const ticketTypeId = await create("ticketing.tickettype", { event, name: "Entry", price: 45 });
  const order = await run<{ id: string; total: number }>(
    "x.ticketing.orderStart",
    { lines: [{ ticketTypeId, quantity: 1 }] },
    as(parent),
  );
  await run(
    "order.recordPayment",
    { id: order.id, amount: order.total, kind: "cash", receivedOn: day(new Date()) },
    staff(),
  );

  serviceTitle = unique("Personal training ");
  const service = await create("bookings.service", {
    title: serviceTitle,
    length: 60,
    step: 60,
    // Booked by staff only: a client reads its title through their own appointment.
    whoBooks: "staff",
  });
  const coach = await createMember();
  coachName = unique("Coach ");
  const staffMemberId = await create("bookings.staffmember", { name: coachName, user: coach.id });
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_staff_qualification (account_id, kind_object, kind_record, set_by, set_at) VALUES (?, 'bookings.service', ?, ?, ?)",
    coach.id,
    service,
    admin.id,
    now,
  );
  await rawSql.run(
    "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
    unique("hrs_"),
    coach.id,
    at(-1).toISOString(),
    at(30).toISOString(),
    admin.id,
    now,
  );
  const booked = await run<{ result: string; appointmentId: string }>(
    "x.bookings.bookAppointment",
    {
      serviceId: service,
      startsAt: at(5).toISOString(),
      personId: parent.personId,
      staffMemberId,
      paidAtDesk: true,
    },
    staff(),
  );
  expect(booked.result).toBe("booked");
  appointment = booked.appointmentId;

  const juniors = await klass("Junior Movers", at(3));
  const strength = await klass("Strength", at(2));
  for (const input of [{ classId: juniors, forPersonId: kid }, { classId: strength }]) {
    expect(await run<{ result: string }>("x.bookings.book", input, as(parent))).toMatchObject({
      result: "booked",
    });
  }
}, 120_000);

describe("one calendar for everything booked", () => {
  it("a parent's class, their child's, a one to one and a ticket: one list, in order", async () => {
    await waitWithJobs(async () => expect((await calendar(parent)).entries).toHaveLength(4), {
      timeout: 20_000,
    });
    const { entries, children } = await calendar(parent);
    expect(children).toEqual([{ id: kid, name: kidName }]);
    const me = { id: parent.personId, self: true, name: null };
    expect(entries).toEqual([
      expect.objectContaining({
        kind: "bookings.booking",
        title: "Strength",
        startsAt: at(2).toISOString(),
        timeZone: "UTC",
        person: me,
        state: "booked",
        section: "bookings.mine",
      }),
      expect.objectContaining({
        kind: "bookings.booking",
        title: "Junior Movers",
        person: { id: kid, self: false, name: kidName },
      }),
      expect.objectContaining({
        kind: "bookings.appointment",
        id: appointment,
        title: serviceTitle,
        who: coachName,
        person: me,
      }),
      expect.objectContaining({
        kind: "ticketing.ticket",
        title: "Handstand workshop",
        place: "Main hall",
        person: me,
        state: "booked",
      }),
    ]);
  });

  it("another member has none of it", async () => {
    const other = (await newCustomer(staff(), "other", { domain: "family.test" })).principal;
    expect(await calendar(other)).toMatchObject({ entries: [], children: [] });
  });

  it("a client reads their own one to one, without what the business wrote on it", async () => {
    await rawSql.run(
      "UPDATE x_bookings_appointment SET note = ? WHERE id = ?",
      "Bad knee",
      appointment,
    );
    const mine = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "my.list",
      { object: "bookings.appointment" },
      as(parent),
    );
    expect(mine.items.map((item) => item.id)).toEqual([appointment]);
    expect(JSON.stringify(mine.items)).not.toContain("Bad knee");
    const other = (await newCustomer(staff(), "stranger", { domain: "family.test" })).principal;
    const theirs = await run<{ items: unknown[] }>(
      "my.list",
      { object: "bookings.appointment" },
      as(other),
    );
    expect(theirs.items).toEqual([]);
  });
});
