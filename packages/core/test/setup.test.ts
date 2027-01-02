// The setup wizard's state and sample data (ADR 0167).

import { PRODUCTS } from "@composable-os/products/built";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invokeByName,
  PRODUCT_VAR,
  parseBespokeProduct,
  setDeployedProduct,
  setupGate,
} from "../src/index.ts";
import { db, rawSql } from "./database.ts";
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
      // Nobody has chosen the phone app's look (stage 141).
      memberApp: null,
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
    expect(PRODUCTS.gym?.setupRequires).toEqual(["timezone", "name"]);
    expect(PRODUCTS.crm?.setupRequires).toBeUndefined();
    expect(parseBespokeProduct({ ...PRODUCTS.gym, setupRequires: ["currency"] })).toBe(
      "its setupRequires is not a list of timezone, name",
    );
    expect(typeof parseBespokeProduct({ ...PRODUCTS.gym })).toBe("object");
  });
});

describe("a product with a setup screen of its own (the gym's Your gym)", () => {
  afterEach(async () => {
    await setDeployedProduct(null);
    await rawSql.run("DELETE FROM core_extensions WHERE id IN ('bookings', 'memberships')");
  });
  type Status = {
    status: string;
    open: boolean;
    needs: string[];
    screen: {
      title: string;
      nameLabel: string;
      nameMissing: string;
      starts: { choices: { key: string }[] } | null;
    } | null;
    getStarted: { key: string; label: string; in: string; route: string }[];
    data: Record<string, unknown>;
  };
  const status = (user: ActingUser = admin) =>
    invokeByName("setup.status", {}, context(user)) as Promise<Status>;
  const gate = () => setupGate({ db: db.query });
  /** A business that has never been set up. */
  const fresh = async () => {
    await rawSql.run("UPDATE core_setup SET status = 'pending', data = '{}' WHERE id = 1");
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
  };
  const install = async (id: string) => {
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
      id,
      admin.id,
      now,
      now,
    );
  };

  it("is the gym's, with its words; the other products keep the wizard", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const { starts, ...words } = (await status()).screen ?? { starts: null };
    expect(starts?.choices.map((s) => s.key)).toEqual(["classes", "openGym"]);
    expect(words).toEqual({
      title: "Your gym",
      nameLabel: "Gym name",
      nameMissing: "Enter the gym's name",
    });
    expect((await gate()).screen).toBe(true);
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    expect((await status()).screen).toBeNull();
    expect((await gate()).screen).toBe(false);
    await setDeployedProduct(null);
    expect((await status()).screen).toBeNull();
  });

  it("a first setup saves the general settings, closes, and leaves Get started on Today", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await fresh();
    await install("bookings");
    await install("memberships");
    expect(await status()).toMatchObject({ status: "pending", open: true, needs: ["timezone"] });
    expect(await gate()).toEqual({ open: true, screen: true });
    expect((await status()).getStarted).toEqual([]);
    // No way past the time zone.
    await expect(
      invokeByName("setup.finish", { outcome: "completed" }, context(admin)),
    ).rejects.toMatchObject({ code: "conflict", details: { needs: ["timezone"] } });
    // What the screen saves is the organisation's general settings, nothing of setup's own.
    await invokeByName(
      "settings.update",
      {
        orgName: "Ironbark Strength",
        timezone: "Australia/Sydney",
        country: "AU",
        baseCurrency: "AUD",
      },
      context(admin),
    );
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect(await invokeByName("settings.get", {}, context(admin))).toMatchObject({
      orgName: "Ironbark Strength",
      timezone: "Australia/Sydney",
      country: "AU",
      baseCurrency: "AUD",
    });
    expect(await gate()).toEqual({ open: false, screen: true });
    const after = await status();
    expect(after).toMatchObject({ status: "completed", open: false, needs: [] });
    expect(after.getStarted).toEqual([
      { key: "class", label: "Add a class", in: "Classes", route: "/x/bookings.series" },
      { key: "plan", label: "Add a membership plan", in: "Members", route: "/s/memberships/plans" },
      { key: "members", label: "Import members", in: "Members", route: "/import?object=person" },
    ]);
    // An admin's list: nobody else is shown it, and nobody else takes it away.
    expect((await status(member)).getStarted).toEqual([]);
    await expect(
      invokeByName("setup.dismissGetStarted", {}, context(member)),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      invokeByName("setup.dismissGetStarted", {}, context(admin, { actor: "mcp" })),
    ).rejects.toBeTruthy();
    expect((await status()).getStarted).toHaveLength(3);
    // Dismissed for good, and nothing else changes.
    await invokeByName("setup.dismissGetStarted", {}, context(admin));
    expect(await status()).toMatchObject({ status: "completed", open: false, getStarted: [] });
    await invokeByName("setup.dismissGetStarted", {}, context(admin));
    expect((await status()).data.getStarted).toBe("dismissed");
  });

  it("lists only what is installed: a gym with no classes pack is not told to add a class", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await fresh();
    await invokeByName("settings.update", { timezone: "Pacific/Auckland" }, context(admin));
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect((await status()).getStarted.map((i) => i.key)).toEqual(["members"]);
  });

  it("the way a gym starts decides what its list says first, and one it has not is refused", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await fresh();
    await invokeByName("settings.update", { timezone: "Australia/Hobart" }, context(admin));
    await expect(
      invokeByName("setup.finish", { outcome: "completed", start: "swimming" }, context(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect((await status()).status).toBe("pending");
    await invokeByName("setup.finish", { outcome: "completed", start: "openGym" }, context(admin));
    expect((await status()).getStarted.map((i) => i.route)).toEqual([
      "/settings/opening-hours",
      "/settings/getting-in",
      "/import?object=person",
    ]);
  });

  it("a gym already set up is not asked again and gets no Get started list", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await rawSql.run("UPDATE core_setup SET status = 'completed', data = '{}' WHERE id = 1");
    await invokeByName("settings.update", { timezone: "Australia/Perth" }, context(admin));
    expect(await gate()).toEqual({ open: false, screen: true });
    expect(await status()).toMatchObject({ open: false, needs: [], getStarted: [] });
    // Opened again from Settings and closed: still none.
    await invokeByName("setup.restart", {}, context(admin));
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect(await status()).toMatchObject({ status: "completed", open: false, getStarted: [] });
  });

  it("a gym set up with no time zone is asked for it, and for nothing after", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await rawSql.run("UPDATE core_setup SET status = 'skipped', data = '{}' WHERE id = 1");
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
    expect(await gate()).toEqual({ open: true, screen: true });
    expect(await status()).toMatchObject({ status: "skipped", open: true, needs: ["timezone"] });
    await invokeByName("settings.update", { timezone: "Australia/Brisbane" }, context(admin));
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect(await gate()).toEqual({ open: false, screen: true });
    expect(await status()).toMatchObject({ open: false, needs: [], getStarted: [] });
    // A product with the wizard never opens for a missing zone.
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
    expect(await gate()).toEqual({ open: false, screen: false });
    expect((await status()).open).toBe(false);
  });

  it("the gym's name is required by the host: setup does not close, and opens again, without one", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await fresh();
    await rawSql.run("DELETE FROM core_settings WHERE key = 'org_name'");
    expect((await status()).needs).toEqual(["timezone", "name"]);
    // A zone alone does not close it, done or skipped.
    await invokeByName("settings.update", { timezone: "Australia/Sydney" }, context(admin));
    expect((await status()).needs).toEqual(["name"]);
    for (const outcome of ["completed", "skipped"]) {
      await expect(invokeByName("setup.finish", { outcome }, context(admin))).rejects.toMatchObject(
        {
          code: "conflict",
          message: "Give the organisation's name before closing setup",
          details: { needs: ["name"] },
        },
      );
    }
    // A name of spaces is no name.
    await invokeByName("settings.update", { orgName: "   " }, context(admin));
    expect((await status()).needs).toEqual(["name"]);
    await invokeByName("settings.update", { orgName: "Ironbark Strength" }, context(admin));
    expect((await status()).needs).toEqual([]);
    await invokeByName("setup.finish", { outcome: "completed" }, context(admin));
    expect(await gate()).toEqual({ open: false, screen: true });
    // Emptied later, the admin is asked for it again; a product with the wizard is not.
    await invokeByName("settings.update", { orgName: "" }, context(admin));
    expect(await gate()).toEqual({ open: true, screen: true });
    expect(await status()).toMatchObject({ status: "completed", open: true, needs: ["name"] });
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    expect(await gate()).toEqual({ open: false, screen: false });
    expect((await status()).needs).toEqual([]);
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await invokeByName("settings.update", { orgName: "Ironbark Strength" }, context(admin));
    expect(await gate()).toEqual({ open: false, screen: true });
  });

  it("a bespoke product's setup screen is held to its shape", () => {
    expect(typeof parseBespokeProduct({ ...PRODUCTS.gym })).toBe("object");
    expect(parseBespokeProduct({ ...PRODUCTS.gym, setupScreen: { title: "Your gym" } })).toBe(
      "its setupScreen is not a setup screen (title, nameLabel, nameMissing, getStarted)",
    );
    expect(
      parseBespokeProduct({
        ...PRODUCTS.gym,
        setupScreen: {
          ...PRODUCTS.gym?.setupScreen,
          getStarted: [{ key: "x", label: "Do it", in: "There", opens: { list: "nonsense" } }],
        },
      }),
    ).toBe("its setupScreen is not a setup screen (title, nameLabel, nameMissing, getStarted)");
  });
});
