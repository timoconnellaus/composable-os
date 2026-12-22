// The setup wizard's state and sample data (ADR 0167).

import { PRODUCTS } from "@composable-os/products/built";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invokeByName,
  PRODUCT_VAR,
  parseBespokeProduct,
  setDeployedProduct,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
});

describe("setup wizard", () => {
  it("starts pending on a fresh install, is resumable, and closes", async () => {
    const first = await invokeByName("setup.status", {}, context(admin));
    expect(first).toMatchObject({ status: "pending", step: "admin", open: true, sampleRecords: 0 });
    await invokeByName("setup.save", { step: "ai", data: { organisation: true } }, context(admin));
    const resumed = await invokeByName("setup.status", {}, context(member));
    expect(resumed).toMatchObject({
      status: "in_progress",
      step: "ai",
      data: { organisation: true },
      open: true,
    });
    await invokeByName("setup.finish", { outcome: "skipped" }, context(admin));
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      status: "skipped",
      open: false,
    });
    await invokeByName("setup.restart", {}, context(admin));
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      status: "in_progress",
      step: "admin",
      data: { organisation: true },
    });
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      status: "completed",
    });
  });

  it("only admins change it, and only in the app", async () => {
    await expect(invokeByName("setup.save", { step: "ai" }, context(member))).rejects.toMatchObject(
      {
        code: "forbidden",
      },
    );
    await expect(
      invokeByName("setup.finish", { outcome: "completed" }, context(admin, { actor: "mcp" })),
    ).rejects.toBeTruthy();
  });

  it("stores the organisation profile through settings.update, ignoring the removed aiMode", async () => {
    const logo = "data:image/png;base64,iVBORw0KGgo=";
    await invokeByName(
      "settings.update",
      {
        orgName: "Acme Ltd",
        logo,
        timezone: "Europe/London",
        // Removed (ADR 0167's amendment); an older client may still send it.
        aiMode: "workers-ai",
        baseCurrency: "GBP",
      },
      context(admin),
    );
    expect(await invokeByName("settings.get", {}, context(member))).toEqual({
      orgName: "Acme Ltd",
      logo,
      timezone: "Europe/London",
      // Not set yet: the business's country is set in the wizard or Settings → General.
      country: null,
      baseCurrency: "GBP",
      assistantName: "Assistant",
    });
    await expect(
      invokeByName("settings.update", { timezone: "Mars/Olympus" }, context(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("sample data", () => {
  it("installs a small set of records and removes exactly those", async () => {
    const own = (await invokeByName("person.create", { givenName: "Mine" }, context(admin))) as {
      id: string;
    };
    const installed = await invokeByName("sample.install", {}, context(admin));
    expect(installed).toEqual({ organisations: 3, people: 6, tasks: 3 });
    const count = async (table: string) =>
      (
        await rawSql.first<{
          n: number;
        }>(`SELECT COUNT(*) AS n FROM ${table} WHERE deleted_at IS NULL`)
      )?.n;
    expect(await count("core_person")).toBe(7);
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      sampleRecords: 12,
    });
    await expect(invokeByName("sample.install", {}, context(admin))).rejects.toMatchObject({
      code: "conflict",
    });

    const removed = (await invokeByName("sample.remove", {}, context(admin))) as {
      removed: number;
    };
    expect(removed.removed).toBe(12);
    expect(await count("core_person")).toBe(1);
    expect(await count("core_organisation")).toBe(0);
    expect(await count("core_task")).toBe(0);
    const mine = await rawSql.first("SELECT id FROM core_person WHERE id = ?", own.id);
    expect(mine).toBeTruthy();
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      sampleRecords: 0,
    });
  });
});

describe("a product that requires the time zone at setup (the gym, stage 100)", () => {
  afterEach(async () => {
    await setDeployedProduct(null);
  });
  const status = () =>
    invokeByName("setup.status", {}, context(admin)) as Promise<{ needs: string[] }>;

  it("refuses to close, completed or skipped, until the zone is chosen", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
    await invokeByName("setup.restart", {}, context(admin));
    expect((await status()).needs).toEqual(["timezone"]);
    for (const outcome of ["skipped", "completed"]) {
      await expect(invokeByName("setup.finish", { outcome }, context(admin))).rejects.toMatchObject(
        { code: "conflict", details: { needs: ["timezone"] } },
      );
    }
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      status: "in_progress",
      open: true,
    });
    await invokeByName("settings.update", { timezone: "Australia/Sydney" }, context(admin));
    expect((await status()).needs).toEqual([]);
    await invokeByName("setup.finish", { outcome: "skipped" }, context(admin));
    expect(await invokeByName("setup.status", {}, context(admin))).toMatchObject({
      status: "skipped",
      open: false,
    });
  });

  it("asks nothing of a product that does not require it", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
    await invokeByName("setup.restart", {}, context(admin));
    expect((await status()).needs).toEqual([]);
    await invokeByName("setup.finish", { outcome: "skipped" }, context(admin));
  });

  it("is declared by the gym only, and a bespoke product naming another requirement is refused", () => {
    expect(PRODUCTS.gym?.setupRequires).toEqual(["timezone"]);
    expect(PRODUCTS.crm?.setupRequires).toBeUndefined();
    expect(parseBespokeProduct({ ...PRODUCTS.gym, setupRequires: ["currency"] })).toBe(
      "its setupRequires is not a list of timezone",
    );
    expect(typeof parseBespokeProduct({ ...PRODUCTS.gym })).toBe("object");
  });
});
