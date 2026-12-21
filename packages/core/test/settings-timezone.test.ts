// The organisation's time zone alone (`settings.timezone`, ADR 0402 amended 2026-12-22): every
// staff account reads it, a pack role's (the gym's coach) included, and so does a customer, so each
// counts the same day as the business. Nothing else of the settings comes back through it, and
// `settings.get` stays staff only.
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  invoke,
  loadPackRole,
  packRoleReaches,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const NOW = new Date().toISOString();
const COACH_ROLE = "programs.staffmember";

let admin: ActingUser;
let member: ActingUser;
let coach: ActingUser;
let customer: CustomerPrincipal;

const zoneOf = (call: Promise<unknown>) => call as Promise<{ timezone: string; chosen: boolean }>;
const asStaff = (user: ActingUser) => zoneOf(invoke("settings.timezone", {}, context(user)));
const asCustomer = () => zoneOf(invoke("settings.timezone", {}, { principal: customer, db }));

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  coach = await createUser("viewer");
  const programs = releasePackExtensions.map((e) => toManifest(e)).find((m) => m.id === "programs");
  if (!programs) throw new Error("no programs pack");
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", programs.id);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', ?, 'test', ?, ?, ?, ?)",
    programs.id,
    programs.version,
    JSON.stringify(programs),
    admin.id,
    NOW,
    NOW,
  );
  await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", COACH_ROLE, coach.id);
  const person = await invoke(
    "person.create",
    { givenName: "Zone", familyName: unique("Member") },
    context(admin),
  );
  customer = { kind: "customer", customerId: `cus_${unique("zone")}`, personId: person.id };
});

describe("settings.timezone", () => {
  it("answers UTC, not chosen, for an organisation that never chose a zone", async () => {
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
    expect(await asStaff(admin)).toEqual({ timezone: "UTC", chosen: false });
    expect(await asCustomer()).toEqual({ timezone: "UTC", chosen: false });
  });

  it("answers the chosen zone to staff, a coach's pack role and a customer, and nothing else", async () => {
    await invoke(
      "settings.update",
      { timezone: "Australia/Sydney", baseCurrency: "AUD", orgName: "Harbour Gym" },
      context(admin),
    );
    for (const answer of [
      await asStaff(admin),
      await asStaff(member),
      await asStaff(coach),
      await asCustomer(),
    ]) {
      expect(answer).toEqual({ timezone: "Australia/Sydney", chosen: true });
    }
  });

  it("takes no input, so no caller asks it for another setting", async () => {
    for (const input of [{ key: "base_currency" }, { keys: ["org_name"] }, { field: "logo" }]) {
      expect(
        (await refusal(invoke("settings.timezone", input as never, context(coach)))).code,
      ).toBe("invalid_input");
      expect(
        (await refusal(invoke("settings.timezone", input as never, { principal: customer, db })))
          .code,
      ).toBe("invalid_input");
    }
  });

  it("is in every pack role's reach, as screens.mine is", async () => {
    const role = await loadPackRole(db.query, coach.id);
    if (!role) throw new Error("no role");
    const op = coreRegistry.get("settings.timezone");
    if (!op) throw new Error("no settings.timezone");
    expect(packRoleReaches(role, op)).toBe(true);
  });

  it("opens nothing else: settings.get stays refused to a coach, a customer and the public", async () => {
    expect((await refusal(invoke("settings.get", {}, context(coach)))).code).toBe("forbidden");
    expect((await refusal(invoke("settings.get", {}, { principal: customer, db }))).code).toBe(
      "unknown_operation",
    );
    expect(
      (await refusal(invoke("settings.get", {}, { principal: { kind: "public" }, db }))).code,
    ).toBe("unknown_operation");
    expect(
      (await refusal(invoke("settings.timezone", {}, { principal: { kind: "public" }, db }))).code,
    ).toBe("unknown_operation");
  });
});
