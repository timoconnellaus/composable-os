// What stage 174's suites on one to ones share (bookings-one-to-one-extras and -people): the shipped
// Bookings and Memberships packs in the real host and sandbox, a coach with open hours, a one to one
// saved from its set-up screen, members and passes. Times are placed from now, on whole hours.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import {
  createAdmin,
  createMember,
  createMonthlyPlan,
  db,
  newCustomer,
  run,
  unique,
} from "./helpers.ts";
import { type FastEngines, fastEngines } from "./jobs.ts";
import { hostWith } from "./pack-files.ts";

const extensionHost = hostWith("bookings", "memberships", "rostering");
const integrations = integrationRuntime(env);
const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const APPT = "bookings.appointment";
export const WEEKLY = "bookings.weeklytime";
let admin: ActingUser;
let fast: FastEngines;

export type Values = Record<string, unknown>;
export const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost,
  ...extra,
});
export const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost,
});
export const create = async (object: string, values: Values) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
export const get = async (object: string, id: string) =>
  (await run<{ values: Values }>("record.get", { object, id }, staff())).values;
export const list = async (object: string, field: string, value: string) =>
  (
    await run<{ items: { id: string; values: Values }[] }>(
      "record.list",
      { object, filter: { field, op: "eq", value }, limit: 100 },
      staff(),
    )
  ).items;
export const at = (days: number, hours = 0) =>
  Math.ceil(Date.now() / HOUR) * HOUR + days * DAY + hours * HOUR;
export const iso = (instant: number) => new Date(instant).toISOString();
export const dateOf = (instant: number) => iso(instant).slice(0, 10);

export interface Coach {
  id: string;
  user: ActingUser;
  name: string;
}
/** A coach open around the clock for 60 days, in UTC. */
export async function newCoach(values: Values = {}): Promise<Coach> {
  const user = await createMember();
  const name = unique("Coach ");
  const id = await create("bookings.staffmember", { name, user: user.id, ...values });
  await rawSql.run(
    "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
    unique("hrs_"),
    user.id,
    iso(Date.now() - DAY),
    iso(Date.now() + 60 * DAY),
    admin.id,
    iso(Date.now()),
  );
  return { id, user, name };
}
export const away = (coach: Coach, from: number, to: number) =>
  rawSql.run(
    "INSERT INTO core_staff_away (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'other', ?, ?, 'UTC', ?, ?)",
    unique("awy_"),
    coach.user.id,
    iso(from),
    iso(to),
    admin.id,
    iso(Date.now()),
  );
export const asCoach = (coach: Coach) => staff({ user: coach.user });

// biome-ignore lint/suspicious/noExplicitAny: each answer is read by the test that made it.
export type Answer = Record<string, any>;
export const call = <T = Answer>(
  name: string,
  input: Values,
  ctx: InvocationContext | OutsideInvocationContext = staff(),
) => run<T>(`x.bookings.${name}`, input, ctx);

/** An hour's one to one at $70, booked to within the hour. */
export async function newOneToOne(coaches: Coach[], values: Values = {}): Promise<string> {
  const saved = await call("oneToOneSave", {
    title: unique("Personal training "),
    lengths: [{ minutes: 60, price: 70 }],
    staff: coaches.map((c) => ({ staffMemberId: c.id })),
    payThere: true,
    closesMinutes: 0,
    online: true,
    ...values,
  });
  return saved.serviceId;
}
export const member = async (label: string) => (await newCustomer(staff(), label)).principal;
export async function passFor(personId: string, uses = 10): Promise<string> {
  const passTypeId = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 100,
    uses,
    validDays: 60,
    status: "on_sale",
    covers: ["sessions"],
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}
/** A membership that covers sessions, as the Memberships pack writes one, and a way to pause it. */
export async function membershipFor(
  personId: string,
): Promise<{ id: string; pause(): Promise<unknown> }> {
  const plan = await createMonthlyPlan(staff(), {
    title: unique("Coached "),
    price: 60,
    status: "on_sale",
    covers: ["sessions"],
  });
  const asPack = staff({
    actor: "extension",
    extension: {
      id: "memberships",
      tool: {
        name: "give",
        humanOnly: true,
        permission: "memberships:plans",
        calledBy: { account: admin.id, actor: "human" },
      },
      permissions: { operations: [], objects: { "memberships.membership": ["read", "write"] } },
    } as never,
  });
  const { id } = await run<{ id: string }>(
    "record.create",
    {
      object: "memberships.membership",
      values: {
        title: "Coached",
        person: personId,
        plan,
        per: "week",
        covers: ["sessions"],
        from: iso(Date.now() - DAY),
      },
    },
    asPack,
  );
  // The subscription's own pause, which only the platform confirms: the record, and the terms the
  // host spends by.
  const pause = async () => {
    await rawSql.run("UPDATE x_memberships_membership SET status = 'paused' WHERE id = ?", id);
    await rawSql.run("UPDATE core_allowance SET live = false WHERE record_id = ?", id);
  };
  return { id, pause };
}
export const left = async (passId: string) => (await get("memberships.pass", passId)).left;
export const book = (
  who: CustomerPrincipal,
  serviceId: string,
  startsAt: number,
  extra: Values = {},
) => call("bookOneToOne", { serviceId, startsAt: iso(startsAt), ...extra }, as(who));

/** Installs the packs for a suite, its workflows without their waits. Returns what puts it back. */
export async function setUp(more: string[] = []): Promise<() => Promise<void>> {
  fast = fastEngines();
  admin = await createAdmin();
  await setPreset("autonomous");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", ...more]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("order.settings.update", { currency: "AUD" }, staff());
  return async () => {
    await setPreset("balanced");
    await fast[Symbol.asyncDispose]();
  };
}
