// The operator's writes to the registry (stage 66 step 7, ADR 0618), registry migration 0795 (a
// client's environment fixed, issue #523 F4; the operations a re-run carries on), and the given
// secrets held for a gatekeeper made per client later (the owner's payments decision).
import { beforeEach, describe, expect, it } from "vitest";
import { buildClientEnvironment, withoutFleetOrigins } from "../src/client-environment-build.ts";
import type { ClientId } from "../src/registry.ts";
import {
  GATEKEEPER_HELD_SECRET_NAMES,
  isGivenSecretName,
  newHostKeys,
  publicKeyOf,
  writeClientSecret,
  writeImportedSecret,
} from "../src/registry-sealing.ts";
import { exportClientSecrets, openingKeyring, readClientSecrets } from "../src/registry-secrets.ts";
import {
  addClientRows,
  beginOperation,
  finishOperation,
  hostnamesTaken,
  listHostnames,
  type NewClient,
  newClientProblems,
  promoteHostname,
  readClient,
  recordSchemaVersion,
  removeClientRows,
  removeHostname,
  saveOperation,
  setClientSetting,
  setClientStatus,
  staffHostnameOf,
  unfinishedOperation,
  wasRemoved,
} from "../src/registry-writes.ts";
import {
  emptyRegistry,
  fleetHost,
  migrateRegistry,
  readRegistry,
  registry,
  registryHandle,
} from "./registry-fixtures.ts";

const gym = (id: string, over: Partial<NewClient> = {}): NewClient => ({
  id,
  environment: "live",
  tier: "standard",
  hostnames: [
    { hostname: `${id}-admin.composableos.app`, surface: "staff" },
    { hostname: `${id}.composableos.app`, surface: "web" },
  ],
  settings: { COS_CLIENT_NAME: "Gym One" },
  ...over,
});

beforeEach(async () => {
  await migrateRegistry();
  await emptyRegistry();
  await registry.prepare("DELETE FROM registry_operations").run();
});

describe("adding a client", () => {
  it("writes its row paused with no schema version, its hostnames verified and marked, and its settings", async () => {
    await addClientRows(registry, gym("gym-one"));
    const row = await readClient(registry, "gym-one" as ClientId);
    expect(row).toMatchObject({ status: "paused", schemaVersion: null, imported: false });
    expect(row?.secretGeneration).toMatch(/^[0-9a-f]{32}$/);
    const snapshot = await readRegistry();
    expect(snapshot.addresses.get("gym-one" as ClientId)).toMatchObject({
      staff: "gym-one-admin.composableos.app",
      web: "gym-one.composableos.app",
    });
    expect(snapshot.settings.get("gym-one" as ClientId)).toEqual({ COS_CLIENT_NAME: "Gym One" });
  });

  it("refuses what the registry would not hold, saying what, before writing", async () => {
    expect(
      newClientProblems(
        gym("admin", {
          hostnames: [{ hostname: "Callback.Fleet.Example", surface: "staff" }],
          settings: { COS_ROOT_KEY: "x" },
        }),
        { callbackHostname: "callback.fleet.example" },
      ),
    ).toEqual([
      'the id: "admin" is reserved',
      "Callback.Fleet.Example is not a canonical hostname",
      "COS_ROOT_KEY is not a client setting (COS_ADDITIONS, API_ALLOWED_ORIGINS, NATIVE_REDIRECT_URIS, APPROVAL_EXPIRY_DAYS, COS_CLIENT_NAME, COS_BUILD_MONTHLY_USD, COS_AI, COS_SIDE_MENU, COS_PRODUCT)",
    ]);
    expect(
      newClientProblems(
        gym("gym-two", { hostnames: [{ hostname: "callback.fleet.example", surface: "staff" }] }),
        { callbackHostname: "callback.fleet.example" },
      ),
    ).toEqual(["callback.fleet.example is the deployment's callback hostname, no client's"]);
    expect(newClientProblems(gym("gym-two", { hostnames: [] }))).toEqual([
      "a client needs a staff hostname",
    ]);
    await expect(addClientRows(registry, gym("Bad Id"))).rejects.toThrow(/Not a client to add/);
    expect((await readRegistry()).clients.size).toBe(0);
  });

  it("is all or nothing: a hostname another client holds leaves no row of the new one", async () => {
    await addClientRows(registry, gym("gym-one"));
    expect(await hostnamesTaken(registry, ["gym-one.composableos.app", "free.example"])).toEqual([
      { hostname: "gym-one.composableos.app", client: "gym-one" },
    ]);
    await expect(
      addClientRows(
        registry,
        gym("gym-two", {
          hostnames: [
            { hostname: "gym-two-admin.composableos.app", surface: "staff" },
            { hostname: "gym-one.composableos.app", surface: "web" },
          ],
        }),
      ),
    ).rejects.toThrow();
    expect(await readClient(registry, "gym-two" as ClientId)).toBeNull();
    expect(await hostnamesTaken(registry, ["gym-two-admin.composableos.app"])).toEqual([]);
  });
});

describe("a staff hostname on the client's own domain (stage 67 step 13)", () => {
  const one = "gym-one" as ClientId;
  const own = gym("gym-one", {
    hostnames: [
      { hostname: "admin.gym-one.example", surface: "staff", verified: false },
      { hostname: "gym-one-admin.composableos.app", surface: "staff" },
      { hostname: "desk.gym-one.example", surface: "desk", verified: false },
    ],
  });

  it("is added unverified beside the fleet's one, takes over as the staff address once promoted, and the fleet's one then goes", async () => {
    expect(newClientProblems(own)).toEqual([]);
    expect(
      newClientProblems(
        gym("gym-two", {
          hostnames: [
            { hostname: "a.gym-two.example", surface: "staff", verified: false },
            { hostname: "b.gym-two.example", surface: "staff", verified: false },
            { hostname: "gym-two-admin.composableos.app", surface: "staff" },
          ],
        }),
      ),
    ).toEqual(["two unverified staff hostnames: name one"]);
    await addClientRows(registry, own);
    expect(await staffHostnameOf(registry, one)).toBe("gym-one-admin.composableos.app");
    await expect(removeHostname(registry, one, "gym-one-admin.composableos.app")).rejects.toThrow(
      /staff hostname stays/,
    );
    await promoteHostname(registry, one, "admin.gym-one.example");
    expect(await staffHostnameOf(registry, one)).toBe("admin.gym-one.example");
    expect((await readRegistry()).addresses.get(one)).toMatchObject({
      staff: "admin.gym-one.example",
      desk: null,
    });
    await expect(removeHostname(registry, one, "admin.gym-one.example")).rejects.toThrow(
      /staff hostname stays/,
    );
    expect(await removeHostname(registry, one, "gym-one-admin.composableos.app")).toBe(true);
    expect(
      (await listHostnames(registry, one)).map((h) => [
        h.hostname,
        h.surface,
        h.verified,
        h.primary,
      ]),
    ).toEqual([
      ["admin.gym-one.example", "staff", true, true],
      ["desk.gym-one.example", "desk", false, false],
    ]);
  });

  it("is never an allowed origin of the client's API, in the registry or in its environment", async () => {
    await addClientRows(registry, own);
    const deployment = { fleetDomain: "composableos.app" };
    await expect(
      setClientSetting(
        registry,
        one,
        "API_ALLOWED_ORIGINS",
        "https://admin.gym-one.example",
        deployment,
      ),
    ).rejects.toThrow(/the client's own staff, desk or preview hostname, which the host serves/);
    // Unverified as it is, and its desk hostname too.
    await expect(
      setClientSetting(
        registry,
        one,
        "API_ALLOWED_ORIGINS",
        "https://desk.gym-one.example",
        deployment,
      ),
    ).rejects.toThrow(/staff, desk or preview hostname/);
    await setClientSetting(
      registry,
      one,
      "API_ALLOWED_ORIGINS",
      "https://www.gym-one.example",
      deployment,
    );
    expect(
      withoutFleetOrigins(
        "https://admin.gym-one.example,https://www.gym-one.example,https://x.composableos.app",
        "callback.composableos.app",
        ["admin.gym-one.example", null],
      ),
    ).toBe("https://www.gym-one.example");
  });
});

describe("a client's environment never changes (issue #523, F4)", () => {
  it("refuses an UPDATE of environment, and of nothing else", async () => {
    await addClientRows(registry, gym("gym-one"));
    await expect(
      registry
        .prepare("UPDATE registry_clients SET environment = 'staging' WHERE id = 'gym-one'")
        .run(),
    ).rejects.toThrow(/environment never changes/);
    expect((await readClient(registry, "gym-one" as ClientId))?.environment).toBe("live");
    // Other columns still change, and an UPDATE naming the same environment is no change.
    await registry
      .prepare(
        "UPDATE registry_clients SET environment = 'live', tier = 'bespoke' WHERE id = 'gym-one'",
      )
      .run();
    expect((await readClient(registry, "gym-one" as ClientId))?.tier).toBe("bespoke");
  });
});

describe("status and schema version", () => {
  it("changes status only from the statuses named, and records the schema version", async () => {
    await addClientRows(registry, gym("gym-one"));
    const id = "gym-one" as ClientId;
    expect(await setClientStatus(registry, id, "active", ["active"])).toBe(false);
    expect(await setClientStatus(registry, id, "active", ["paused"])).toBe(true);
    expect(await setClientStatus(registry, id, "active")).toBe(false);
    await recordSchemaVersion(registry, id, 857);
    expect(await readClient(registry, id)).toMatchObject({ status: "active", schemaVersion: 857 });
    await expect(recordSchemaVersion(registry, id, 1.5)).rejects.toThrow(/whole number/);
  });
});

describe("removing a client", () => {
  it("deletes its rows and keeps its id for good: adding it again is refused", async () => {
    await addClientRows(registry, gym("gym-one"));
    const before = await readClient(registry, "gym-one" as ClientId);
    await removeClientRows(registry, "gym-one" as ClientId);
    expect(await readClient(registry, "gym-one" as ClientId)).toBeNull();
    expect(await wasRemoved(registry, "gym-one")).toBe(true);
    const kept = await registry
      .prepare("SELECT secret_generation FROM registry_removed_clients WHERE id = 'gym-one'")
      .first<{ secret_generation: string }>();
    expect(kept?.secret_generation).toBe(before?.secretGeneration);
    expect(await hostnamesTaken(registry, ["gym-one.composableos.app"])).toEqual([]);
    await expect(addClientRows(registry, gym("gym-one"))).rejects.toThrow(/never used again/);
  });
});

describe("operations a re-run carries on", () => {
  it("holds one unfinished run of a kind for a client, read back by the next run", async () => {
    const op = await beginOperation(registry, "add", "gym-one", { step: "rows" });
    await expect(beginOperation(registry, "add", "gym-one", { step: "rows" })).rejects.toThrow();
    // Another client's, or another kind, is its own.
    await beginOperation(registry, "add", "gym-two", { step: "rows" });
    await beginOperation(registry, "update", null, { step: "pause" });
    await expect(beginOperation(registry, "update", null, {})).rejects.toThrow();
    await saveOperation(registry, op.id, { step: "migrated" });
    expect((await unfinishedOperation(registry, "add", "gym-one"))?.state).toEqual({
      step: "migrated",
    });
    await finishOperation(registry, op.id, "succeeded", { step: "done" });
    expect(await unfinishedOperation(registry, "add", "gym-one")).toBeNull();
    await beginOperation(registry, "add", "gym-one", { step: "rows" });
  });

  it("moves no version stamp: no host reads operations", async () => {
    const before = (await readRegistry()).stamp;
    const op = await beginOperation(registry, "remove", "gym-one", {});
    await finishOperation(registry, op.id, "undone", {});
    expect((await readRegistry()).stamp).toBe(before);
  });
});

describe("an imported client's own secrets (review of #526, S5)", () => {
  it("are refused when too weak to sign its sessions, the value never in the message", async () => {
    await addClientRows(registry, gym("gym-imp", { imported: true }));
    const keys = await newHostKeys();
    const publicKey = await publicKeyOf(keys.secretsPrivateKey);
    const place = {
      environment: "live" as const,
      client: "gym-imp" as ClientId,
      name: "BETTER_AUTH_SECRET",
    };
    const weak = "abcabcabcabcabcabcabcabcabcabcabcabc";
    const error = await writeImportedSecret(registry, publicKey, place, weak).catch((e) => e);
    expect(String(error)).toMatch(/distinct/);
    expect(String(error)).not.toContain(weak);
    await expect(writeImportedSecret(registry, publicKey, place, "short")).rejects.toThrow(/32/);
    await writeImportedSecret(registry, publicKey, place, "0123456789abcdef".repeat(4));
  });
});

describe("a client's Stripe keys (the owner's payments decision, 2026-11-27)", () => {
  it("are given secrets: sealed and carried by an export, in no client's environment", async () => {
    for (const name of GATEKEEPER_HELD_SECRET_NAMES) expect(isGivenSecretName(name)).toBe(true);
    await addClientRows(registry, gym("gym-one"));
    const keys = await newHostKeys();
    const publicKey = await publicKeyOf(keys.secretsPrivateKey);
    const place = { environment: "live" as const, client: "gym-one" as ClientId };
    await writeClientSecret(
      registry,
      publicKey,
      { ...place, name: "STRIPE_SECRET_KEY" },
      "sk_test_one",
    );
    await writeClientSecret(
      registry,
      publicKey,
      { ...place, name: "STRIPE_WEBHOOK_SECRET" },
      "whsec_one",
    );
    const opened = await readClientSecrets(
      registry,
      await openingKeyring(keys.secretsPrivateKey),
      "live",
      "gym-one" as ClientId,
      false,
    );
    expect(opened.given).toEqual({
      STRIPE_SECRET_KEY: "sk_test_one",
      STRIPE_WEBHOOK_SECRET: "whsec_one",
    });
    const record = await readClient(registry, "gym-one" as ClientId);
    if (!record) throw new Error("added");
    const exported = await exportClientSecrets(
      {
        REGISTRY: registry,
        COS_ROOT_KEY: keys.rootKey,
        COS_SECRETS_PRIVATE_KEY: keys.secretsPrivateKey,
      },
      record,
    );
    expect(exported.given.STRIPE_SECRET_KEY).toBe("sk_test_one");
    // The builder takes a given value only into a name ENV_NAMES says a given secret fills.
    const built = buildClientEnvironment(
      {
        ...fleetHost,
        COS_PROPS_KEY: "registry-writes-test-props-key-0123456789",
        COS_HOST_ENVIRONMENT: "live",
      } as never,
      { client: record, settings: {}, database: registryHandle, given: opened.given },
    ) as unknown as Record<string, unknown>;
    // A given name ENV_NAMES lists is taken; the held ones are not.
    expect(
      buildClientEnvironment(
        {
          ...fleetHost,
          COS_PROPS_KEY: "registry-writes-test-props-key-0123456789",
          COS_HOST_ENVIRONMENT: "live",
        } as never,
        {
          client: record,
          settings: {},
          database: registryHandle,
          given: { TYPESAFE_API_KEY: "ts-key" },
        },
      ) as unknown as Record<string, unknown>,
    ).toHaveProperty("TYPESAFE_API_KEY", "ts-key");
    expect(built.STRIPE_SECRET_KEY).toBeUndefined();
    expect(built.STRIPE_WEBHOOK_SECRET).toBeUndefined();
  });
});

describe("the AI switch (ADR 1800)", () => {
  it("is the client's own COS_AI, or with none the deployment's", async () => {
    await addClientRows(registry, gym("gym-one"));
    const client = await readClient(registry, "gym-one" as ClientId);
    if (!client) throw new Error("added");
    const aiOf = (fleet: object, settings: Record<string, string>) =>
      (
        buildClientEnvironment(
          {
            ...fleetHost,
            COS_PROPS_KEY: "registry-writes-test-props-key-0123456789",
            COS_HOST_ENVIRONMENT: "live",
            ...fleet,
          } as never,
          { client, settings, database: registryHandle, given: {} },
        ) as { COS_AI?: string }
      ).COS_AI;
    expect(aiOf({ COS_AI: "off" }, {})).toBe("off");
    expect(aiOf({ COS_AI: "off" }, { COS_AI: "on" })).toBe("on");
    expect(aiOf({ COS_AI: "on" }, { COS_AI: "off" })).toBe("off");
    expect(aiOf({}, {})).toBeUndefined();
  });
});

describe("the one side menu's switch (ADR 2700)", () => {
  it("is the client's own COS_SIDE_MENU and never the deployment's: off for whoever has none", async () => {
    await addClientRows(registry, gym("gym-one"));
    const client = await readClient(registry, "gym-one" as ClientId);
    if (!client) throw new Error("added");
    const switchOf = (fleet: object, settings: Record<string, string>) =>
      (
        buildClientEnvironment(
          {
            ...fleetHost,
            COS_PROPS_KEY: "registry-writes-test-props-key-0123456789",
            COS_HOST_ENVIRONMENT: "live",
            ...fleet,
          } as never,
          { client, settings, database: registryHandle, given: {} },
        ) as { COS_SIDE_MENU?: string }
      ).COS_SIDE_MENU;
    expect(switchOf({}, {})).not.toBe("on");
    expect(switchOf({ COS_SIDE_MENU: "on" }, {})).not.toBe("on");
    expect(switchOf({}, { COS_SIDE_MENU: "on" })).toBe("on");
    expect(switchOf({ COS_SIDE_MENU: "on" }, { COS_SIDE_MENU: "off" })).toBe("off");
  });
});
