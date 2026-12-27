// Who's going to a class (stage 156, ADR 2160) on the shipped packs: Community holds each person's
// yes and Bookings the class, neither knows the other, and the host joins them.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run } from "./helpers.ts";
import { hostWith } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const extensionHost = hostWith("bookings", "memberships", "programs", "community");

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;

let pass: string;
async function member(givenName: string, familyName: string, shown?: boolean) {
  const { principal } = await newCustomer(staff(), givenName, { givenName });
  await run("person.update", { id: principal.personId, familyName }, staff());
  await run(
    "x.memberships.givePass",
    { personId: principal.personId, passTypeId: pass, reason: "Integration test" },
    staff(),
  );
  if (shown) await run("x.community.showMe", { onClassLists: true }, as(principal));
  return principal;
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "community"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  pass = await create("memberships.passtype", {
    title: "Twenty classes",
    price: 50,
    uses: 20,
    validDays: 120,
    status: "on_sale",
  });
}, 120_000);

it("shows those who said yes to people who could book, until they or the business say no", async () => {
  const [tom, mei, priya] = [
    await member("Tom", "Ferreira", true),
    await member("Mei", "Zhou"),
    await member("Priya", "Nair"),
  ];
  const classType = await create("bookings.classtype", { name: "Reformer" });
  const klass = (startsAt: number) =>
    create("bookings.class", {
      classType,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(startsAt + HOUR).toISOString(),
      timezone: "UTC",
      places: 10,
    });
  const classes = [await klass(Date.now() + 26 * HOUR), await klass(Date.now() + 50 * HOUR)];
  for (const classId of classes) {
    for (const who of [tom, mei]) {
      const out = await run<{ result: string }>("x.bookings.book", { classId }, as(who));
      expect(out.result).toBe("booked");
    }
  }
  const going = (classId: string) => run("x.bookings.going", { classId }, as(priya));
  for (const classId of classes) {
    expect(await going(classId)).toEqual({
      going: { count: 1, people: [{ name: "Tom F", picture: null }] },
    });
  }
  const nobody = async () => {
    for (const classId of classes) {
      expect(JSON.stringify(await going(classId))).not.toContain("Tom");
    }
  };
  // A class that is over: who was there is nobody's to read.
  const over = await klass(Date.now() + 74 * HOUR);
  await run("x.bookings.book", { classId: over }, as(tom));
  expect(await going(over)).toMatchObject({ going: { count: 1 } });
  await rawSql.run(
    "UPDATE x_bookings_class SET starts_at = ?, ends_at = ? WHERE id = ?",
    new Date(Date.now() - 2 * HOUR).toISOString(),
    new Date(Date.now() - HOUR).toISOString(),
    over,
  );
  expect(await going(over)).toEqual({ going: null });
  // The person's own switch takes them off every class at once.
  await run("x.community.showMe", { onClassLists: false }, as(tom));
  await nobody();
  await run("x.community.showMe", { onClassLists: true }, as(tom));
  // The business's hides it all.
  await run(
    "extensionSettings.update",
    { extension: "bookings", values: { whosGoing: false } },
    staff(),
  );
  await nobody();
  // One journey of some thirty calls into the sandbox: ten seconds here, more on a CI machine.
}, 60_000);
