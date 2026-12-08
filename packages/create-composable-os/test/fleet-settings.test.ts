// A running client's settings and its first admin (stage 66 step 9, ADR 0618 "The first client's
// day one"): `cos client setting list|set|unset`, `cos client first-admin`, `cos client
// first-admin-token` and `cos client add --admin --name`, against the registry's real migrations
// on Node's SQLite.
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyMigrations, type MigrationLevel } from "@composable-os/db";
import {
  type ClientId,
  operatorSettingProblem,
  parseFirstAdmin,
  REGISTRY_MIGRATIONS_TABLE,
  readRegistry,
} from "@composable-os/db/registry";
import {
  addClientRows,
  readClientSettings,
  setClientSetting,
} from "@composable-os/db/registry-writes";
import type { KitProduct } from "@composable-os/products";
import { productById, releasedProducts } from "@composable-os/products/built";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addClient,
  additionsProblems,
  type FleetContext,
  type PackCatalogue,
  packCatalogue,
} from "../src/fleet/clients.ts";
import { nodeD1 } from "../src/fleet/node-d1.ts";
import type { Operator } from "../src/fleet/operator-client.ts";
import { registryMigrations } from "../src/fleet/run.ts";
import {
  addSettingsProblems,
  firstAdminCommand,
  firstAdminTokenCommand,
  nameSetting,
  productCommand,
  settingCommand,
  setupTokenSource,
} from "../src/fleet/settings.ts";
import type { Io } from "../src/io.ts";

/** Just enough of the operator's Worker for `cos client add`. */
const operator = {
  async op<T>(action: string): Promise<T> {
    const level: MigrationLevel = {
      latest: "0001_m.sql",
      applied: 1,
      schemaVersion: 1,
      expectedSchemaVersion: 1,
      upToDate: true,
    };
    if (action === "place") return { first: true } as T;
    if (action === "migrate") return { applied: ["0001_m.sql"], failed: null, level } as T;
    if (action === "level") return level as T;
    throw new Error(`no such action ${action}`);
  },
} as unknown as Operator;

/** A release that carries the CRM's packs and a few more; Offers requires Memberships. */
const release: PackCatalogue = {
  carried: ["deals", "leads", "lifecycle", "ticketing", "content", "memberships", "offers"],
  requires: { offers: ["memberships"] },
  // The products it carries, as its kit's products.json says (stage 92 Part B).
  products: releasedProducts(),
};

let registry: D1Database;
let lines: string[];
const io = (answers: string[] = [], interactive = false): Io => ({
  interactive,
  out: (l) => lines.push(l),
  err: (l) => lines.push(l),
  ask: async () => answers.shift() ?? "",
});
const ctx = (over: Partial<FleetContext> = {}): FleetContext => ({
  registry,
  operator,
  fleet: {
    environment: "live",
    callbackHostname: "callback.fleet.example",
    domain: "fleet.example",
    secretsPublicKey: "unused",
  },
  migrations: [{ name: "0001_m.sql", queries: ["CREATE TABLE t (v)"] }],
  packs: release,
  io: io(),
  yes: false,
  dryRun: false,
  ...over,
});
const own = (id: string) => readClientSettings(registry, id as ClientId);
const set = (name: string, value: string, over: Partial<FleetContext> = {}) =>
  settingCommand(ctx(over), release, "set", "gym-a", name, value);

beforeEach(async () => {
  registry = nodeD1();
  await applyMigrations(registry, registryMigrations(), { table: REGISTRY_MIGRATIONS_TABLE });
  lines = [];
  // No web hostname: a client's own domain needs the fleet's zone (stage 66 step 8), which these
  // registry-only tests have not got. Its staff hostname is its own verified hostname.
  await addClient(ctx(), { id: "gym-a", settings: { COS_PRODUCT: "fixture-b" } });
});

describe("cos client setting (G4)", () => {
  it("sets and unsets what may change on a running client, each value checked", async () => {
    expect(await set("API_ALLOWED_ORIGINS", "https://www.gym-a.example")).toBe(0);
    expect((await own("gym-a")).API_ALLOWED_ORIGINS).toBe("https://www.gym-a.example");
    expect(lines.join("\n")).toMatch(/within 10 seconds/);
    for (const [name, value] of [
      ["API_ALLOWED_ORIGINS", "http://www.gym-a.example"],
      ["API_ALLOWED_ORIGINS", "https://www.gym-a.example/path"],
      ["APPROVAL_EXPIRY_DAYS", "0"],
      ["COS_CLIENT_NAME", "Line\nbreak"],
      ["COS_CLIENT_NAME", "<b>Gym</b>"],
    ] as const) {
      await expect(set(name, value), `${name}=${value}`).rejects.toThrow(new RegExp(name));
    }
    await set("COS_CLIENT_NAME", "Gym A Studio");
    // Replacing or removing a value asks first; --yes answers.
    await expect(set("COS_CLIENT_NAME", "Gym A")).rejects.toThrow(/pass --yes/);
    await expect(
      settingCommand(ctx(), release, "unset", "gym-a", "COS_CLIENT_NAME", undefined),
    ).rejects.toThrow(/pass --yes/);
    await settingCommand(
      ctx({ yes: true }),
      release,
      "unset",
      "gym-a",
      "COS_CLIENT_NAME",
      undefined,
    );
    expect(await own("gym-a")).toEqual({
      API_ALLOWED_ORIGINS: "https://www.gym-a.example",
      COS_PRODUCT: "fixture-b",
    });
    // What the host reads is what was written.
    expect((await readRegistry(registry)).settings.get("gym-a" as ClientId)).toMatchObject({
      API_ALLOWED_ORIGINS: "https://www.gym-a.example",
    });
  });

  it("sets the builder's monthly allowance (stage 87 step 7), only as US dollars", async () => {
    for (const value of ["-1", "abc", "12.345", "10001", "1e3", " 25"]) {
      await expect(set("COS_BUILD_MONTHLY_USD", value), value).rejects.toThrow(
        /COS_BUILD_MONTHLY_USD/,
      );
    }
    expect(await set("COS_BUILD_MONTHLY_USD", "12.50")).toBe(0);
    expect((await own("gym-a")).COS_BUILD_MONTHLY_USD).toBe("12.50");
    expect(await set("COS_BUILD_MONTHLY_USD", "0", { yes: true })).toBe(0);
    expect((await readRegistry(registry)).settings.get("gym-a" as ClientId)).toMatchObject({
      COS_BUILD_MONTHLY_USD: "0",
    });
  });

  it("refuses every allowed origin under the fleet's domain, the client's own staff hostname too, as the host drops them (S4)", async () => {
    await addClient(ctx(), { id: "gym-b", settings: { COS_PRODUCT: "fixture-b" } });
    for (const origin of [
      "https://gym-b-admin.fleet.example",
      "https://gym-a-admin.fleet.example",
      "https://fleet.example",
      "https://evil.clients.fleet.example",
    ]) {
      await expect(set("API_ALLOWED_ORIGINS", origin), origin).rejects.toThrow(
        /under the fleet's domain/,
      );
    }
    // The client's own site is fine.
    expect(await set("API_ALLOWED_ORIGINS", "https://www.gym-a.example")).toBe(0);
  });

  it("takes a native redirect only as the client's app's, cos's loopback or https on its own hostname (S5)", async () => {
    for (const value of [
      "javascript:alert(1)",
      "http://evil.example/cb",
      "https://evil.example/cb",
      "https://gym-b-admin.fleet.example/cb",
      "gyma://elsewhere",
      "gyma://staff-sign-in/extra",
      "http://127.0.0.1/somewhere",
      "https://staff-sign-in",
    ]) {
      await expect(set("NATIVE_REDIRECT_URIS", value), value).rejects.toThrow(
        /NATIVE_REDIRECT_URIS/,
      );
    }
    const good =
      "gymapp://staff-sign-in,http://127.0.0.1/cos-sign-in,https://gym-a-admin.fleet.example/app/sign-in";
    expect(await set("NATIVE_REDIRECT_URIS", good)).toBe(0);
    expect((await own("gym-a")).NATIVE_REDIRECT_URIS).toBe(good);
  });

  it("refuses every other setting, saying why, and changes nothing on a dry run", async () => {
    for (const [name, why] of [
      ["APPROVAL_FLOOR", /policy/],
      ["AUTH_ALLOW_SIGNUP", /never on a fleet/],
      ["IDENTITY_PROVIDER", /who every staff account is/],
      ["COS_FIRST_ADMIN", /first-admin/],
      ["COS_ORG_EXTENSIONS", /deploy/],
      ["AI_PROVIDERS", /the fleet's, for every client/],
      ["NOT_A_SETTING", /not a client setting/],
    ] as const) {
      await expect(set(name, "x"), name).rejects.toThrow(why);
    }
    await set("COS_CLIENT_NAME", "G", { dryRun: true });
    expect(await own("gym-a")).toEqual({ COS_PRODUCT: "fixture-b" });
    expect(lines.join("\n")).toMatch(/Nothing was changed \(--dry-run\)/);
    await expect(
      settingCommand(ctx(), release, "set", "gym-b", "COS_CLIENT_NAME", "G"),
    ).rejects.toThrow(/No client gym-b/);
  });

  it("checks an allowed origin at add's own write, failing closed without the fleet's domain (S-R1)", async () => {
    const client = (origin: string) => ({
      id: "gym-c",
      environment: "live" as const,
      tier: "standard" as const,
      hostnames: [{ hostname: "gym-c-admin.fleet.example", surface: "staff" as const }],
      settings: { API_ALLOWED_ORIGINS: origin },
    });
    await expect(addClientRows(registry, client("https://www.gym-c.example"))).rejects.toThrow(
      /the fleet's domain is needed/,
    );
    await expect(
      addClientRows(registry, client("https://gym-a-admin.fleet.example"), {
        fleetDomain: "fleet.example",
      }),
    ).rejects.toThrow(/under the fleet's domain/);
    await expect(
      addClientRows(registry, client("https://gym-c-admin.fleet.example"), {
        fleetDomain: "fleet.example",
      }),
    ).rejects.toThrow(/under the fleet's domain/);
    await addClientRows(registry, client("https://www.gym-c.example"), {
      fleetDomain: "fleet.example",
    });
    expect((await own("gym-c")).API_ALLOWED_ORIGINS).toBe("https://www.gym-c.example");
  });

  it("holds the same list where the write is: the registry's own write refuses them too (S3)", async () => {
    for (const [name, value] of [
      ["AUTH_ALLOW_SIGNUP", "true"],
      ["COS_FIRST_ADMIN", "{}"],
      ["API_ALLOWED_ORIGINS", "https://gym-b-admin.fleet.example"],
    ] as const) {
      await expect(
        setClientSetting(registry, "gym-a" as ClientId, name, value, {
          fleetDomain: "fleet.example",
        }),
        name,
      ).rejects.toThrow(new RegExp(name));
    }
  });

  it("lists the client's own settings: the first admin as set, with its expiry, the address only when asked", async () => {
    await firstAdminCommand(ctx(), "gym-a", "owner@gym-a.example", {
      source: { sha256: "a".repeat(64) },
    });
    lines = [];
    await settingCommand(ctx(), release, "list", "gym-a", undefined, undefined);
    const text = lines.join("\n");
    expect(text).toContain("COS_PRODUCT=fixture-b");
    expect(text).toMatch(/COS_FIRST_ADMIN=set, its setup link until \S+/);
    expect(text).not.toContain("owner@gym-a.example");
    expect(text).not.toContain("a".repeat(64));
    lines = [];
    await settingCommand(ctx(), release, "list", "gym-a", undefined, undefined, {
      showEmail: true,
    });
    expect(lines.join("\n")).toContain("COS_FIRST_ADMIN=set for owner@gym-a.example");
  });
});

describe("COS_ADDITIONS (G4; stage 81 step 3)", () => {
  it("only widens, with packs the installed release carries, the product lacks, and what they require", async () => {
    await expect(set("COS_ADDITIONS", "ticketing,bookings")).rejects.toThrow(
      /names bookings, which this release does not carry/,
    );
    await expect(set("COS_ADDITIONS", "offers")).rejects.toThrow(/lacks memberships/);
    await expect(set("COS_ADDITIONS", "deals")).rejects.toThrow(/which the product already has/);
    await expect(set("COS_ADDITIONS", "ticketing,Content")).rejects.toThrow(/pack ids/);
    expect(await set("COS_ADDITIONS", "ticketing")).toBe(0);
    await expect(set("COS_ADDITIONS", "content", { yes: true })).rejects.toThrow(
      /only widen: ticketing would be taken out/,
    );
    await expect(
      settingCommand(ctx({ yes: true }), release, "unset", "gym-a", "COS_ADDITIONS", undefined),
    ).rejects.toThrow(/never unset/);
    // Wider: replacing asks, then it is written; the host installs the new pack itself.
    await expect(set("COS_ADDITIONS", "ticketing,offers,memberships")).rejects.toThrow(
      /pass --yes/,
    );
    expect(await set("COS_ADDITIONS", "ticketing,offers,memberships", { yes: true })).toBe(0);
    expect((await own("gym-a")).COS_ADDITIONS).toBe("ticketing,offers,memberships");
    expect(lines.join("\n")).toMatch(/installs each newly listed pack/);
  });

  it("turn on a switchable part of a pack the client has, as <pack>:<part> (stage 91 step 4)", async () => {
    // A release whose Ticketing declares a switchable part (none shipped does yet).
    const parts: PackCatalogue = { ...release, switchable: { ticketing: ["waitlist"] } };
    const setParts = (value: string, over: Partial<FleetContext> = {}) =>
      settingCommand(ctx({ packs: parts, ...over }), parts, "set", "gym-a", "COS_ADDITIONS", value);
    await expect(setParts("ticketing:waitlist")).rejects.toThrow(
      /a part of ticketing, which the client does not have: add the pack too/,
    );
    await expect(setParts("ticketing,ticketing:queue")).rejects.toThrow(
      /not a switchable part of ticketing in this release \(it has waitlist\)/,
    );
    await expect(setParts("deals:waitlist")).rejects.toThrow(
      /not a switchable part of deals in this release \(it has none\)/,
    );
    expect(await setParts("ticketing,ticketing:waitlist")).toBe(0);
    expect((await own("gym-a")).COS_ADDITIONS).toBe("ticketing,ticketing:waitlist");
    // Only wider: a part is never switched off by taking it out.
    await expect(setParts("ticketing", { yes: true })).rejects.toThrow(
      /only widen: ticketing:waitlist would be taken out/,
    );
    // The release's switchable parts are read from its client kit's roles.json.
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
    const kit = new Map([
      ["packs.json", bytes(["bookings", "ticketing"])],
      [
        "contract/roles.json",
        bytes({
          requires: {},
          parts: {
            bookings: { waitlist: { label: "W", switchable: true }, notes: { label: "N" } },
          },
        }),
      ],
    ]);
    expect(packCatalogue(kit)?.switchable).toEqual({ bookings: ["waitlist"] });
    // A part the product turns on already is nothing to add.
    expect(
      additionsProblems("ticketing:waitlist", ["ticketing"], parts, { ticketing: ["waitlist"] }),
    ).toEqual([
      "COS_ADDITIONS turns on ticketing:waitlist, which the product already turns on: an addition adds a part it lacks",
    ]);
  });

  it("are checked at add as the setting command checks them, every other name refused (S2)", async () => {
    expect(
      addSettingsProblems({ COS_PRODUCT: "fixture-b", COS_ADDITIONS: "offers" }, release)[0],
    ).toMatch(/lacks memberships/);
    expect(addSettingsProblems({}, release)[0]).toMatch(/--product <id> is required/);
    expect(addSettingsProblems({ COS_FIRST_ADMIN: "{}" }, release)[0]).toMatch(/--admin/);
    expect(
      addSettingsProblems({ COS_CLIENT_NAME: " Gym", COS_PRODUCT: "fixture-b" }, release)[0],
    ).toMatch(/space/);
    for (const [name, value, why] of [
      ["AUTH_ALLOW_SIGNUP", "true", /never on a fleet/],
      ["IDENTITY_PROVIDER", "cloudflare-access", /who every staff account is/],
      ["AI_MODEL_ROLES", "{}", /the fleet's, for every client/],
      ["APPROVAL_FLOOR", '{"*":{}}', /policy/],
      // A client's packs and menu are its product's (stage 81): never given by hand.
      ["COS_PACKS", "ticketing", /product's and its additions/],
      ["COS_PRESET", "fixture", /a client's menu is its product's/],
    ] as const) {
      expect(addSettingsProblems({ [name]: value }, release)[0], name).toMatch(why);
      // The registry's write refuses them as well, whatever calls it.
      await expect(
        addClient(ctx(), { id: "gym-c", settings: { COS_PRODUCT: "fixture-b", [name]: value } }),
        name,
      ).rejects.toThrow(new RegExp(name));
    }
    expect(() => nameSetting("")).toThrow(/--name/);
    expect(nameSetting("Gym A Studio")).toEqual({ COS_CLIENT_NAME: "Gym A Studio" });
  });
});

describe("a client's product, COS_PRODUCT (stage 81 step 3)", () => {
  it("is one of the release's products, given at add, and not changed by the setting command", async () => {
    // `cos client add gym-b --product fixture`.
    const withFixture = {
      ...release,
      carried: [...release.carried, ...(productById("fixture")?.packs ?? [])],
    };
    expect(addSettingsProblems({ COS_PRODUCT: "fixture" }, withFixture)).toEqual([]);
    // A release without the product's packs cannot run it.
    expect(addSettingsProblems({ COS_PRODUCT: "fixture" }, release)[0]).toMatch(
      /the product fixture needs .*which this release does not carry/,
    );
    await addClient(ctx({ packs: withFixture }), {
      id: "gym-b",
      settings: { COS_PRODUCT: "fixture" },
    });
    expect((await own("gym-b")).COS_PRODUCT).toBe("fixture");
    // An unknown product, at add and by the registry's own write.
    expect(addSettingsProblems({ COS_PRODUCT: "salon" }, release)[0]).toMatch(
      /COS_PRODUCT: one of the release's products \(crm, fixture, fixture-b, gym\)/,
    );
    await expect(
      addClient(ctx(), { id: "gym-c", settings: { COS_PRODUCT: "salon" } }),
    ).rejects.toThrow(/COS_PRODUCT/);
    // The setting command does not change a product: `cos client product set` shows first that
    // nothing the client sees changes.
    await expect(set("COS_PRODUCT", "fixture", { yes: true })).rejects.toThrow(
      /cos client product set/,
    );
    // Two clients, two products: what the host reads per client.
    const settings = (await readRegistry(registry)).settings;
    expect(settings.get("gym-a" as ClientId)?.COS_PRODUCT).toBe("fixture-b");
    expect(settings.get("gym-b" as ClientId)?.COS_PRODUCT).toBe("fixture");
  });

  it("is checked against the release's products.json, never against cos's own (stage 92 Part B)", async () => {
    // A release that carries a product this cos was not built with, and not the fixture.
    const { fixture: carried } = releasedProducts();
    const salon: PackCatalogue = {
      ...release,
      carried: [...release.carried, ...(carried?.packs ?? [])],
      products: { salon: { ...(carried as KitProduct), label: "Salon" } },
    };
    expect(addSettingsProblems({ COS_PRODUCT: "salon" }, salon)).toEqual([]);
    expect(addSettingsProblems({ COS_PRODUCT: "fixture" }, salon)[0]).toMatch(
      /COS_PRODUCT: one of the release's products \(salon\)/,
    );
    expect(addSettingsProblems({ COS_PRODUCT: "salon", COS_ADDITIONS: "ofers" }, salon)[0]).toMatch(
      /COS_ADDITIONS names ofers, which this release does not carry/,
    );
    await addClient(ctx({ packs: salon }), { id: "gym-b", settings: { COS_PRODUCT: "salon" } });
    expect((await own("gym-b")).COS_PRODUCT).toBe("salon");
    // A release whose kit names no products: none may be named.
    const none: PackCatalogue = { carried: release.carried, requires: release.requires };
    expect(addSettingsProblems({ COS_PRODUCT: "fixture-b" }, none)[0]).toMatch(
      /one of the release's products, and it names none/,
    );
    await expect(
      addClient(ctx({ packs: none }), { id: "gym-c", settings: { COS_PRODUCT: "fixture-b" } }),
    ).rejects.toThrow(/names no products/);
  });
});

describe("the commands, through cos itself", () => {
  it("checks add's label, admin and settings before anything is written, and routes setting and first-admin", async () => {
    const { buildFixtureRelease } = await import("@composable-os/release/testing");
    const { runIn, startWorld } = await import("./world.ts");
    const world = await startWorld();
    try {
      await world.github.publish(
        await buildFixtureRelease({
          version: "1.0.0",
          fleet: true,
          clientGatekeepers: true,
          // Its kit: the packs it carries and its products (stage 92 Part B), which `--product`
          // is checked against.
          client: {
            "packs.json": JSON.stringify(release.carried),
            "products.json": JSON.stringify(releasedProducts()),
          },
        }),
      );
      const keysPath = join(mkdtempSync(join(tmpdir(), "s66s9-")), "staging.json");
      expect(
        (await runIn(world, "fleet", "keys", "--env", "staging", "--out", keysPath)).code,
      ).toBe(0);
      const install = await runIn(
        world,
        "fleet",
        "install",
        "--env",
        "staging",
        "--keys-file",
        keysPath,
        "--callback-hostname",
        "callback.staging.example",
        "--domain",
        "staging.example",
        "--ai",
        "off",
      );
      expect(install.code, install.output).toBe(0);
      const client = (...args: string[]) => runIn(world, "client", ...args, "--env", "staging");
      const hash = "b".repeat(64);
      for (const [args, said] of [
        [["add", "gym-a", "--product", "crm", "--label", " Gym A"], /--label: no space/],
        [["add", "gym-a", "--product", "fixture-b", "--admin", "not an address"], /--admin/],
        [
          ["add", "gym-a", "--product", "crm", "--setting", "COS_PACKS=*"],
          /COS_PACKS is not set this way/,
        ],
        [["add", "gym-a"], /--product <id> is required/],
        [
          ["add", "gym-a", "--product", "crm", "--setting", "COS_FIRST_ADMIN={}"],
          /--admin <email>/,
        ],
        [
          ["add", "gym-a", "--product", "crm", "--setting", "AUTH_ALLOW_SIGNUP=true"],
          /never on a fleet/,
        ],
        [["add", "gym-a", "--product", "salon"], /COS_PRODUCT: one of the release's/],
        [["setting", "set", "gym-a", "COS_PRESET", "gym"], /COS_PRESET is not set this way/],
        [
          ["add", "gym-a", "--product", "fixture-b", "--admin", "owner@gym-a.example"],
          /--admin-token-sha256 <sha256>/,
        ],
        [
          [
            "add",
            "gym-a",
            "--product",
            "fixture-b",
            "--admin",
            "owner@gym-a.example",
            "--admin-token-sha256",
            "abc",
          ],
          /not a SHA-256/,
        ],
        [["setting", "set", "gym-a", "COS_CLIENT_NAME", "Gym A"], /No client gym-a/],
        [["setting", "set", "gym-a", "AUTH_ALLOW_SIGNUP", "true"], /never on a fleet/],
        [["first-admin", "gym-a", "--email", "owner@gym-a.example"], /--token-sha256 <sha256>/],
        [
          ["first-admin", "gym-a", "--email", "owner@gym-a.example", "--token-sha256", hash],
          /No client gym-a/,
        ],
      ] as const) {
        const { code, output } = await client(...args);
        expect(code, args.join(" ")).toBe(1);
        expect(output, args.join(" ")).toMatch(said);
      }
      // Refused before anything: no client was written.
      expect((await client("list")).output).not.toContain("gym-a");
      // The owner's helper: offline, refused in CI.
      const offline = await runIn(
        world,
        "client",
        "first-admin-token",
        "--staff-hostname",
        "gym-a-admin.staging.example",
      );
      expect(offline.code, offline.output).toBe(0);
      expect(offline.output).toMatch(
        /https:\/\/gym-a-admin\.staging\.example\/sign-in#first-admin=[A-Za-z0-9_-]{43}/,
      );
      expect(offline.output).toMatch(/\b[0-9a-f]{64}\b/);
    } finally {
      world.server.close();
    }
  });
});

describe("cos client first-admin (G5)", () => {
  /** A token and its hash, as the owner's `first-admin-token` makes them. */
  const TOKEN = randomBytes(32).toString("base64url");
  const HASH = createHash("sha256").update(TOKEN).digest("hex");

  it("with the token's hash: stores it, and prints neither a token, a link nor the address", async () => {
    const now = new Date("2026-11-27T00:00:00.000Z");
    // A dry run prints nothing of it.
    await firstAdminCommand(ctx({ dryRun: true }), "gym-a", "owner@gym-a.example", {
      source: { sha256: HASH },
    });
    expect((await own("gym-a")).COS_FIRST_ADMIN).toBeUndefined();
    expect(
      await firstAdminCommand(ctx(), "gym-a", " Owner@Gym-A.example ", {
        source: { sha256: HASH },
        now,
      }),
    ).toBe(0);
    expect(parseFirstAdmin((await own("gym-a")).COS_FIRST_ADMIN)).toEqual({
      email: "owner@gym-a.example",
      sha256: HASH,
      expires: "2026-11-30T00:00:00.000Z",
    });
    const text = lines.join("\n");
    expect(text).toContain("its setup link works until 2026-11-30T00:00:00.000Z");
    expect(text).not.toMatch(/owner@gym-a\.example|first-admin=|sign-in/i);
    expect(text).not.toContain(HASH);
  });

  it("the owner's helper makes a token whose link and hash the host accepts, and refuses CI", () => {
    const out: string[] = [];
    const helperIo = { ...io(), out: (l: string) => out.push(l) };
    expect(firstAdminTokenCommand(helperIo, {}, "gym-a-admin.fleet.example", TOKEN)).toBe(0);
    expect(out.join("\n")).toContain(
      `https://gym-a-admin.fleet.example/sign-in#first-admin=${TOKEN}`,
    );
    expect(out.join("\n")).toContain(HASH);
    for (const env of [{ CI: "true" }, { GITHUB_ACTIONS: "true" }]) {
      expect(() => firstAdminTokenCommand(helperIo, env, "gym-a-admin.fleet.example")).toThrow(
        /never in CI/,
      );
    }
    expect(() => firstAdminTokenCommand(helperIo, {}, "not a host")).toThrow(/--staff-hostname/);
  });

  it("makes and prints a link only with --print-link, and never in CI", async () => {
    const token = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
    await firstAdminCommand(ctx(), "gym-a", "owner@gym-a.example", {
      source: { print: true },
      token,
    });
    expect(lines.join("\n")).toContain(
      `https://gym-a-admin.fleet.example/sign-in#first-admin=${token}`,
    );
    expect(parseFirstAdmin((await own("gym-a")).COS_FIRST_ADMIN)?.sha256).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
    for (const env of [{ CI: "true" }, { GITHUB_ACTIONS: "true" }]) {
      expect(() => setupTokenSource(undefined, true, env, "--token-sha256")).toThrow(
        /refused in CI/,
      );
    }
    expect(() => setupTokenSource(undefined, false, {}, "--token-sha256")).toThrow(
      /--token-sha256 <sha256>/,
    );
    expect(() => setupTokenSource(HASH, true, {}, "--token-sha256")).toThrow(/not both/);
    for (const bad of ["abc", HASH.toUpperCase(), `${HASH}0`, TOKEN]) {
      expect(() => setupTokenSource(bad, false, {}, "--token-sha256"), bad).toThrow(
        /not a SHA-256/,
      );
    }
    expect(setupTokenSource(HASH, false, { CI: "true" }, "--token-sha256")).toEqual({
      sha256: HASH,
    });
  });

  it("refuses an address that is not one and a client that does not exist", async () => {
    const source = { sha256: HASH };
    await expect(firstAdminCommand(ctx(), "gym-a", "not an address", { source })).rejects.toThrow(
      /--email/,
    );
    await expect(
      firstAdminCommand(ctx(), "gym-z", "owner@gym-z.example", { source }),
    ).rejects.toThrow(/No client gym-z/);
  });

  it("never lets the setting command write it", () => {
    expect(operatorSettingProblem("COS_FIRST_ADMIN", "{}")).toMatch(/cos client first-admin/);
  });
});

describe("the client's name moves to COS_CLIENT_NAME (registry migration 1590, stage 81 step 3)", () => {
  it("keeps each client's own name under the new name, and a client that has both keeps the new one", async () => {
    const fresh = nodeD1();
    const all = registryMigrations();
    const before = all.filter((m) => m.name < "1590");
    expect(before.length).toBeLessThan(all.length);
    await applyMigrations(fresh, before, { table: REGISTRY_MIGRATIONS_TABLE });
    const now = new Date().toISOString();
    for (const id of ["gym-old", "gym-both"]) {
      await fresh
        .prepare(
          "INSERT INTO registry_clients (id, environment, status, tier, created_at, updated_at) VALUES (?, 'live', 'active', 'standard', ?, ?)",
        )
        .bind(id, now, now)
        .run();
    }
    const setting = (client: string, name: string, value: string) =>
      fresh
        .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, ?, ?)")
        .bind(client, name, value)
        .run();
    await setting("gym-old", "COS_PRODUCT_LABEL", "Old Gym");
    await setting("gym-both", "COS_PRODUCT_LABEL", "Before");
    await setting("gym-both", "COS_CLIENT_NAME", "After");
    await applyMigrations(fresh, all, { table: REGISTRY_MIGRATIONS_TABLE });
    const { results } = await fresh
      .prepare("SELECT client, name, value FROM registry_settings ORDER BY client, name")
      .all<{ client: string; name: string; value: string }>();
    expect(results).toEqual([
      { client: "gym-both", name: "COS_CLIENT_NAME", value: "After" },
      { client: "gym-old", name: "COS_CLIENT_NAME", value: "Old Gym" },
    ]);
  });
});

describe("cos client product set (stage 81 step 5)", () => {
  const fixturePacks = productById("fixture")?.packs ?? [];
  /** A client added before products: its own packs and preset rows, and its name. */
  const legacy = async (packs: readonly string[], preset: string | null) => {
    await registry
      .prepare("DELETE FROM registry_settings WHERE client = 'gym-a' AND name LIKE 'COS_%'")
      .run();
    const rows: [string, string][] = [
      ["COS_PACKS", packs.join(",")],
      ["COS_CLIENT_NAME", "Gym A"],
      ...(preset ? ([["COS_PRESET", preset]] as [string, string][]) : []),
    ];
    for (const [name, value] of rows) {
      await registry
        .prepare("INSERT INTO registry_settings (client, name, value) VALUES ('gym-a', ?, ?)")
        .bind(name, value)
        .run();
    }
  };
  const move = (over: Partial<FleetContext> = {}, product = "fixture") =>
    productCommand(ctx({ io: io(), ...over }), "set", "gym-a", product);

  it("prints the packs, menu and name before and after, and changes nothing on a dry run", async () => {
    await legacy([...fixturePacks, "shop"], "fixture");
    const before = await own("gym-a");
    expect(await move({ dryRun: true })).toBe(0);
    const shown = lines.join("\n");
    const packs = [...fixturePacks, "shop"].sort().join(", ");
    expect(shown).toContain(`packs: ${packs} → ${packs}`);
    expect(shown).toContain("menu:  fixture's → fixture's");
    expect(shown).toContain("name:  Gym A → Gym A");
    expect(shown).toContain("additions: shop (packs it has that fixture does not list)");
    expect(shown).toContain("Nothing was changed (--dry-run)");
    expect(await own("gym-a")).toEqual(before);
  });

  it("writes its product and additions and removes its packs and preset rows, once confirmed", async () => {
    await legacy([...fixturePacks, "shop"], "fixture");
    await expect(move()).rejects.toThrow(/pass --yes/);
    expect(await move({ yes: true })).toBe(0);
    expect(await own("gym-a")).toEqual({
      COS_CLIENT_NAME: "Gym A",
      COS_PRODUCT: "fixture",
      COS_ADDITIONS: "shop",
    });
    // Run again, it has nothing to do.
    lines = [];
    expect(await move({ yes: true })).toBe(0);
    expect(lines.at(-1)).toBe("gym-a already runs fixture. Nothing was changed.");
  });

  it("asks for the client's id at a terminal", async () => {
    await legacy(fixturePacks, "fixture");
    await expect(move({ io: io(["gym-b"], true) })).rejects.toThrow(/Not confirmed/);
    expect((await own("gym-a")).COS_PACKS).toBeDefined();
    expect(await move({ io: io(["gym-a"], true) })).toBe(0);
    expect(await own("gym-a")).toEqual({ COS_CLIENT_NAME: "Gym A", COS_PRODUCT: "fixture" });
  });

  it("refuses when the client would get a pack it has not got, or another menu", async () => {
    await legacy(
      fixturePacks.filter((p) => p !== "jobs"),
      "fixture",
    );
    await expect(move({ yes: true })).rejects.toThrow(
      /fixture lists jobs, which gym-a does not have: it would be installed/,
    );
    await legacy(fixturePacks, "fixture-b");
    await expect(move({ yes: true })).rejects.toThrow(
      /its menu would be fixture's, not fixture-b's/,
    );
    await legacy(fixturePacks, null);
    await expect(move({ yes: true })).rejects.toThrow(
      /its menu would be fixture's, not none \(its packs' suggested places\)/,
    );
    // Nothing was written by any of them.
    expect((await own("gym-a")).COS_PRODUCT).toBeUndefined();
  });

  it("refuses a product the release does not have, and needs the verb", async () => {
    await expect(move({ yes: true }, "salon")).rejects.toThrow(/one of the release's products/);
    await expect(productCommand(ctx(), "get", "gym-a", "fixture")).rejects.toThrow(
      /cos client product set <id> <product>/,
    );
    await expect(productCommand(ctx(), "set", "gym-z", "fixture")).rejects.toThrow(
      /No client gym-z/,
    );
  });

  it("moves a client already on another product only when nothing it sees changes", async () => {
    // gym-a runs fixture-b (beforeEach): the fixture's menu and packs differ, so it is refused.
    await expect(move({ yes: true })).rejects.toThrow(/would change/);
    expect((await own("gym-a")).COS_PRODUCT).toBe("fixture-b");
  });
});
