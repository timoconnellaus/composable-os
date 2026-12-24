// ADR 0990 and the review of #571 (L1): installing a shipped pack that adds its part to a role
// accounts already hold gives them that part at once, with no admin act on the accounts. A person
// installing it is told so first: `extension.install` refuses (conflict, rule role_join, how many
// hold it) until it is called again with the role's key in `joins`. A deploy's own install, and an
// install that adds no part to a held role, are not asked.
import { type ActingUser, newId } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import { refusal, run, staff } from "./programs-fixture.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "bookings", shipped: true }, staff(admin));
}, 180_000);

describe("a role join is confirmed by the person installing (ADR 0990)", () => {
  it("names the role and its holders, installs once confirmed, and is not asked again", async () => {
    const id = newId("user");
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role, pack_role) VALUES (?, 'Coach Kim', ?, TRUE, ?, ?, 'viewer', 'bookings.staffmember')",
      id,
      `${id}@example.com`,
      now,
      now,
    );
    const refused = await refusal(
      run("extension.install", { id: "programs", shipped: true }, staff(admin)),
    );
    expect(refused.code).toBe("conflict");
    expect(refused.message).toMatch(
      /adds its part to the Staff member role, which 1 account holds/,
    );
    expect(refused.details).toMatchObject({
      rule: "role_join",
      joins: [{ key: "staffmember", label: "Staff member", holders: 1 }],
    });
    const installed = await rawSql.first("SELECT id FROM core_extensions WHERE id = 'programs'");
    expect(installed).toBeNull();
    const done = await run<{ roleJoins: unknown[] }>(
      "extension.install",
      { id: "programs", shipped: true, joins: ["staffmember"] },
      staff(admin),
    );
    expect(done.roleJoins).toEqual([{ key: "staffmember", label: "Staff member", holders: 1 }]);
    // Installed again (an upgrade of a pack already giving its part): nothing to confirm.
    await run("extension.install", { id: "programs", shipped: true }, staff(admin));
  });
});
