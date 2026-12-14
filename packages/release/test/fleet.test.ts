// A fleet deployment, a host of many clients (stage 66 step 7, ADR 0618): what the deploy engine
// adds, checked against ADR 0615's list ("What a many-client deployment binds"), and that a
// single-client deployment's uploads have none of it. The app and the runner are not Workers since
// stage 68 (ADR 1310), so the engine adds nothing to them (the fixture release still carries a
// Worker of each role, as the engine's single-client tests use them, until stage 97).
import { describe, expect, it } from "vitest";
import {
  CloudflareClient,
  type DeploymentState,
  deployWorkers,
  type FleetDeployInput,
  fleetDeploymentNames,
  installRelease,
  openBundle,
  provisionDeployment,
  renamedPrefix,
} from "../src/index.ts";
import { buildFixtureRelease, FakeCloudflare, testPostgres } from "../src/testing/index.ts";

const ACCOUNT = "acc0000000000000000000000000test";
const KEYS: FleetDeployInput = {
  keys: {
    rootKey: "root-key-root-key-root-key-root-key-root-ke",
    secretsPrivateKey: "secrets-key-secrets-key-secrets-key-secret",
    bindingKey: "binding-key-binding-key-binding-key-bindin",
    propsKey: "props-key-props-key-props-key-props-key-pro",
  },
};

function state(over: Partial<DeploymentState> = {}): DeploymentState {
  return {
    version: "1.0.0",
    accountId: ACCOUNT,
    hostname: "demo-app.example.workers.dev",
    hostnameMode: "workers.dev",
    identityProvider: "better-auth",
    channel: "stable",
    gatekeepers: ["demo-gatekeeper-test"],
    workerNames: {},
    vars: {},
    resources: {},
    ...over,
  };
}
const fleet = (environment: "live" | "staging") => ({
  environment,
  callbackHostname:
    environment === "live" ? "callback.fleet.example" : "callback-staging.fleet.example",
  domain: "fleet.example",
  secretsPublicKey: "public-key",
});

async function setup() {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  return { cf, api };
}
type Binding = { type: string; name: string } & Record<string, unknown>;
const bindingsOf = (cf: FakeCloudflare, script: string) => {
  const s = cf.scripts.get(script);
  const live = s?.versions.find((v) => v.id === s.current) ?? s?.versions.at(-1);
  return (live?.metadata.bindings ?? []) as Binding[];
};
const named = (list: Binding[], name: string) => list.find((b) => b.name === name);
const secrets = {
  "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) },
  "demo-gatekeeper-test": { CLIENT_SECRET: "c" },
};

describe("a fleet deployment", () => {
  it("binds what ADR 0615's list still holds, on the fleet's own Workers, and nothing on the app or the runner", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    // No fan-out or parking queue, no parking ledger, no key and no props on the app or the
    // runner: they run on Node since stage 68 (ADR 1310).
    for (const worker of ["demo-app", "demo-runner"]) {
      const b = bindingsOf(cf, worker);
      for (const name of [
        "CLIENT_FANOUT",
        "CLIENT_PARKING",
        "CLIENT_PARKING_LEDGER",
        "COS_HOST_ENVIRONMENT",
        "COS_CALLBACK_HOSTNAME",
        "CHECKS_SANDBOX",
      ]) {
        expect(named(b, name), `${worker} ${name}`).toBeUndefined();
      }
      expect([...(cf.scripts.get(worker)?.secrets.keys() ?? [])]).not.toContain("COS_ROOT_KEY");
      expect(cf.scripts.get(worker)?.migrationTag ?? "").not.toMatch(/fleet$/);
    }
    expect(named(bindingsOf(cf, "demo-app"), "RUNNER")?.props).toBeUndefined();
    expect([...cf.queues.keys()].filter((q) => /fanout|parking/.test(q))).toEqual([]);
    // The operator's Worker: the registry, exports, and the keys to open secrets. No key-value:
    // the MCP OAuth store is rows in each client's schema (stage 68 step 4); no files bucket: the
    // app's went with its Worker (files are on S3, stage 68 step 9).
    const op = bindingsOf(cf, "demo-operator");
    for (const name of ["HYPERDRIVE", "COS_REGISTRY", "EXPORTS", "COS_HOST_ENVIRONMENT"]) {
      expect(named(op, name), name).toBeTruthy();
    }
    expect(named(op, "OAUTH_KV")).toBeFalsy();
    expect(named(op, "BLOBS")).toBeFalsy();
    // No binding to the host: a client's extension source moves with its database (stage 68
    // step 3), so the runner's WorkspaceTransfer of stage 87 step 11 is gone.
    expect(
      op.filter((b) => (b as { service?: string }).service === "demo-runner").map((b) => b.name),
    ).toEqual([]);
    expect([...(cf.scripts.get("demo-operator")?.secrets.keys() ?? [])].sort()).toEqual([
      "COS_ROOT_KEY",
      "COS_SECRETS_PRIVATE_KEY",
    ]);
    // Every gatekeeper's BASE_URL is under the one callback address.
    expect(named(bindingsOf(cf, "demo-gatekeeper-test"), "BASE_URL")).toMatchObject({
      text: "https://callback.fleet.example/gatekeeper/test",
    });
    // The fleet's database, and the exports bucket that keeps a removed client's export 90 days.
    expect([...cf.hyperdrive.values()].map((h) => h.name)).toEqual(["demo"]);
    expect(cf.r2Lifecycle.get("demo-exports")).toMatchObject({
      rules: [{ deleteObjectsTransition: { condition: { maxAge: 90 * 24 * 60 * 60 } } }],
    });
  });

  it("refuses one value for both keys, and a fleet deploy without its keys", async () => {
    const { api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const same = { ...KEYS, keys: { ...KEYS.keys, propsKey: KEYS.keys.bindingKey } };
    await expect(
      installRelease({
        api,
        bundle,
        state: state({ fleet: fleet("live") }),
        secrets,
        fleet: same,
        postgres: testPostgres(),
      }),
    ).rejects.toThrow(/must differ/);
    await expect(
      installRelease({
        api,
        bundle,
        state: state({ fleet: fleet("live") }),
        secrets,
        postgres: testPostgres(),
      }),
    ).rejects.toThrow(/needs its keys/);
  });

  it("gives staging its own Workers, registry and exports: nothing shared with live", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    const names = fleetDeploymentNames(bundle.manifest, "staging");
    await installRelease({
      api,
      bundle,
      state: state({
        fleet: fleet("staging"),
        workerNames: names.workers,
        resourceNames: names.resources,
      }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    expect([...cf.hyperdrive.values()].map((h) => h.name).sort()).toEqual(["demo", "demo-staging"]);
    const op = bindingsOf(cf, "demo-operator-staging");
    expect(named(op, "COS_HOST_ENVIRONMENT")).toMatchObject({ text: "staging" });
    expect(named(op, "EXPORTS")).toMatchObject({ bucket_name: "demo-exports-staging" });
    const app = bindingsOf(cf, "demo-app-staging");
    expect(named(app, "RUNNER")).toMatchObject({ service: "demo-runner-staging" });
    // The runner's Workflows exist, by their staging names: uploading the runner makes none.
    expect(cf.workflows.get("demo-automation-staging")).toMatchObject({
      script: "demo-runner-staging",
    });
  });
});

describe("a resource a later release declares, on a fleet (the beta.25 staging upgrade)", () => {
  it("names a client product's new resource with the prefix its others were given", () => {
    const names = {
      demo: "gym",
      "demo-blobs": "gym-staging-blobs",
      "demo-app-oauth-kv": "gym-staging-app-oauth-kv",
      "demo-automation": "gym-staging-automation",
    };
    expect(renamedPrefix(names)).toEqual({ from: "demo-", to: "gym-staging-" });
    expect(renamedPrefix({})).toBeNull();
    expect(renamedPrefix({ demo: "gym" })).toBeNull();
  });
});

describe("a Workflow a later release adds, on a fleet (issue COS-30)", () => {
  const SYNC = { binding: "SYNC_WORKFLOW", name: "demo-sync", className: "SyncWorkflow" };
  const install = async (api: CloudflareClient, environment: "live" | "staging") => {
    const v1 = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const names = fleetDeploymentNames(v1.manifest, environment);
    const installed = await installRelease({
      api,
      bundle: v1,
      state: state({
        fleet: fleet(environment),
        workerNames: names.workers,
        ...(environment === "staging" ? { resourceNames: names.resources } : {}),
      }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    return installed.state;
  };
  const v2 = async () =>
    openBundle(
      (await buildFixtureRelease({ version: "1.1.0", fleet: true, workflows: [SYNC] })).bundle,
    );
  /** `cos fleet upgrade`'s upload: provision what the state lacks, then deploy. */
  const upgrade = async (api: CloudflareClient, from: DeploymentState) => {
    const bundle = await v2();
    const made = await provisionDeployment(api, bundle.manifest, from, { only: "missing" });
    const upgraded = { ...from, ...made };
    await deployWorkers({ api, bundle, state: upgraded, secrets: {}, fleet: KEYS });
    return { made, upgraded };
  };

  it("is made and bound as -staging on staging, though live runs one of the release's name; a re-run makes nothing new", async () => {
    const { cf, api } = await setup();
    const live = await install(api, "live");
    const staging = await install(api, "staging");
    // Live upgrades first: it keeps the release's names.
    const liveUp = await upgrade(api, live);
    expect(liveUp.made.resourceNames).toBeUndefined();
    expect(cf.workflows.get("demo-sync")).toEqual({
      className: "SyncWorkflow",
      script: "demo-runner",
    });
    expect(named(bindingsOf(cf, "demo-runner"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync",
    });
    // Staging: live's `demo-sync` is another Worker's, so staging's own is made.
    const { made, upgraded } = await upgrade(api, staging);
    expect(made.resourceNames).toEqual({
      ...staging.resourceNames,
      "demo-sync": "demo-sync-staging",
    });
    expect(made.resourceNames).not.toHaveProperty("demo-runner:Workspace");
    expect(cf.workflows.get("demo-sync-staging")).toEqual({
      className: "SyncWorkflow",
      script: "demo-runner-staging",
    });
    expect(cf.workflows.get("demo-sync")).toMatchObject({ script: "demo-runner" });
    expect(named(bindingsOf(cf, "demo-runner-staging"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync-staging",
    });
    // A re-run after a failure that left the state unwritten: the same name, nothing new.
    const workflows = [...cf.workflows.keys()].sort();
    const again = await upgrade(api, staging);
    expect(again.made).toEqual(made);
    expect([...cf.workflows.keys()].sort()).toEqual(workflows);
    // And one from the state it wrote: recorded, so never looked up or renamed.
    expect((await upgrade(api, upgraded)).made).toEqual(made);
    const recorded = { ...staging.resourceNames, "demo-sync": "demo-sync-kept" };
    const kept = await upgrade(api, { ...staging, resourceNames: recorded });
    expect(kept.made.resourceNames).toEqual(recorded);
  });

  it("one staging already runs under the release's name (an upgrade before this fix) is kept and recorded", async () => {
    const { cf, api } = await setup();
    const staging = await install(api, "staging");
    // The upgrade before this fix: deployed with no name for it, so made as `demo-sync`.
    await deployWorkers({ api, bundle: await v2(), state: staging, secrets: {}, fleet: KEYS });
    expect(cf.workflows.get("demo-sync")).toMatchObject({ script: "demo-runner-staging" });
    const { made, upgraded } = await upgrade(api, staging);
    expect(made.resourceNames).toEqual({ ...staging.resourceNames, "demo-sync": "demo-sync" });
    expect(cf.workflows.has("demo-sync-staging")).toBe(false);
    expect(named(bindingsOf(cf, "demo-runner-staging"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync",
    });
    // Later upgrades keep it.
    expect((await upgrade(api, upgraded)).made.resourceNames).toEqual(made.resourceNames);
    expect(cf.workflows.has("demo-sync-staging")).toBe(false);
  });
});

describe("email sending on a fleet (issue #529)", () => {
  it("takes each client's own sender domains: SENDER_DOMAINS_PER_CLIENT on a fleet's, not on a single client's", async () => {
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }))
        .bundle,
    );
    const withEmail = { gatekeepers: ["demo-gatekeeper-email-send", "demo-gatekeeper-test"] };
    const fleetSide = await setup();
    await installRelease({
      api: fleetSide.api,
      bundle,
      state: state({ ...withEmail, fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    expect(
      named(bindingsOf(fleetSide.cf, "demo-gatekeeper-email-send"), "SENDER_DOMAINS_PER_CLIENT"),
    ).toMatchObject({
      type: "plain_text",
      text: "true",
    });
    const single = await setup();
    await installRelease({
      api: single.api,
      bundle,
      state: state(withEmail),
      secrets,
      postgres: testPostgres(),
    });
    expect(
      named(bindingsOf(single.cf, "demo-gatekeeper-email-send"), "SENDER_DOMAINS_PER_CLIENT")?.text,
    ).not.toBe("true");
  });
});

describe('INTERNAL_DOMAINS on a fleet (ADR 0618, "A fleet\'s gatekeepers")', () => {
  it("is always empty on a fleet's email-send gatekeeper, whatever a state var says; a single client keeps its own", async () => {
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }))
        .bundle,
    );
    const over = {
      gatekeepers: ["demo-gatekeeper-email-send", "demo-gatekeeper-test"],
      vars: { "demo-gatekeeper-email-send": { INTERNAL_DOMAINS: "gym-a.example" } },
    };
    const fleetSide = await setup();
    await installRelease({
      api: fleetSide.api,
      bundle,
      state: state({ ...over, fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    const onFleet = bindingsOf(fleetSide.cf, "demo-gatekeeper-email-send").filter(
      (b) => b.name === "INTERNAL_DOMAINS",
    );
    expect(onFleet).toEqual([{ type: "plain_text", name: "INTERNAL_DOMAINS", text: "" }]);
    const single = await setup();
    await installRelease({
      api: single.api,
      bundle,
      state: state(over),
      secrets,
      postgres: testPostgres(),
    });
    expect(
      named(bindingsOf(single.cf, "demo-gatekeeper-email-send"), "INTERNAL_DOMAINS")?.text,
    ).toBe("gym-a.example");
  });
});

describe("an imported client's videos", () => {
  it("have their creator read: its stamp, null for none, undefined when the account has no such video", async () => {
    const { cf, api } = await setup();
    const held = "c".repeat(32);
    const stamped = "e".repeat(32);
    cf.streamCreators.set(held, null);
    cf.streamCreators.set(stamped, "live:gym-a");
    expect(await api.streamVideoCreator(ACCOUNT, held)).toBeNull();
    expect(await api.streamVideoCreator(ACCOUNT, stamped)).toBe("live:gym-a");
    expect(await api.streamVideoCreator(ACCOUNT, "d".repeat(32))).toBeUndefined();
    await expect(api.streamVideoCreator(ACCOUNT, "../x")).rejects.toThrow(/Stream/);
  });
});

describe("a single-client deployment", () => {
  it("deploys no fleet Worker and binds nothing of a fleet's, from a release that carries them", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({ api, bundle, state: state(), secrets, postgres: testPostgres() });
    expect([...cf.scripts.keys()].sort()).toEqual([
      "demo-app",
      "demo-gatekeeper-test",
      "demo-runner",
    ]);
    const names = [...bindingsOf(cf, "demo-app"), ...bindingsOf(cf, "demo-runner")].map(
      (b) => b.name,
    );
    for (const fleetName of [
      "REGISTRY",
      "COS_REGISTRY",
      "CLIENT_FANOUT",
      "CLIENT_PARKING",
      "CLIENT_PARKING_LEDGER",
      "COS_HOST_ENVIRONMENT",
      "COS_ROOT_KEY",
      "COS_BINDING_KEY",
    ]) {
      expect(names).not.toContain(fleetName);
    }
    expect(named(bindingsOf(cf, "demo-app"), "RUNNER")?.props).toBeUndefined();
    expect([...cf.hyperdrive.values()].map((h) => h.name)).toEqual(["demo"]);
  });
});

// Stage 87 step 4 (ADR 1092): the checks sandbox on a fleet. cos-checks is a fleet Worker with a
// container; the engine makes its container application with the release's image from the
// account's registry and ties it to the Worker's Durable Object namespace. An upgrade of a fleet
// installed before it provisions it; a later release rolls it forward. The runner's binding to it
// went with the runner's Worker (stage 68, ADR 1310); stage 69 runs the checks on AWS.
describe("the checks sandbox on a fleet", () => {
  const IMAGE = (tag: string) => `registry.cloudflare.com/${ACCOUNT}/demo-checks:${tag}`;

  it("makes the container application", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, checks: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toEqual([
      { class_name: "ChecksContainer" },
    ]);
    const apps = [...cf.containerApplications.values()];
    expect(apps).toEqual([
      {
        id: "app-1",
        name: "demo-checks-checkscontainer",
        configuration: { image: IMAGE("1.0.0"), instance_type: "standard-1" },
        max_instances: 0,
        durable_objects: { namespace_id: "ns-demo-checks-ChecksContainer" },
        rollouts: [],
      },
    ]);
    // Nothing binds it: the runner that sent it checks is not a Worker since stage 68.
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
  });

  it("provisions it on an upgrade of a fleet installed without it, then rolls a new image out", async () => {
    const { cf, api } = await setup();
    const first = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const installed = await installRelease({
      api,
      bundle: first,
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
      postgres: testPostgres(),
    });
    expect(cf.scripts.has("demo-checks")).toBe(false);

    // The upgrade, as cos fleet upgrade runs it: what is missing provisioned, then the Workers.
    const upgrade = async (version: string) => {
      const bundle = await openBundle(
        (await buildFixtureRelease({ version, fleet: true, checks: true })).bundle,
      );
      const provisioned = await provisionDeployment(api, bundle.manifest, installed.state, {
        only: "missing",
      });
      const st = { ...installed.state, version, resources: provisioned.resources };
      await deployWorkers({ api, bundle, state: st, secrets, fleet: KEYS });
    };
    await upgrade("1.1.0");
    const made = [...cf.containerApplications.values()];
    expect(made.map((a) => [a.name, a.configuration.image, a.rollouts])).toEqual([
      ["demo-checks-checkscontainer", IMAGE("1.1.0"), []],
    ]);

    // The next release: the same application, its new image rolled out to every container.
    await upgrade("1.2.0");
    const after = [...cf.containerApplications.values()];
    expect(after.map((a) => [a.id, a.configuration.image, a.rollouts])).toEqual([
      ["app-1", IMAGE("1.2.0"), [{ image: IMAGE("1.2.0") }]],
    ]);
    // Deployed again unchanged: nothing made, nothing rolled out.
    await upgrade("1.2.0");
    expect([...cf.containerApplications.values()][0]?.rollouts).toHaveLength(1);
  });

  // Without the image or the permission, a fleet degrades: cos-checks runs no container and one
  // line says what to set up. A later upgrade with both adds the application.
  const release = async (version: string, over: { checksImagePushed?: boolean } = {}) =>
    openBundle((await buildFixtureRelease({ version, fleet: true, checks: true, ...over })).bundle);
  const upgradeTo = async (
    api: Parameters<typeof deployWorkers>[0]["api"],
    installed: Awaited<ReturnType<typeof installRelease>>,
    bundle: Awaited<ReturnType<typeof openBundle>>,
    log: (line: string) => void = () => {},
  ) => {
    const provisioned = await provisionDeployment(api, bundle.manifest, installed.state, {
      only: "missing",
    });
    const st = {
      ...installed.state,
      version: bundle.manifest.version,
      resources: provisioned.resources,
    };
    await deployWorkers({ api, bundle, state: st, secrets, fleet: KEYS, log });
  };

  it("without the release's image, makes no application, then makes it when a later release has it", async () => {
    const { cf, api } = await setup();
    const lines: string[] = [];
    const installed = await installRelease({
      api,
      bundle: await release("1.0.0", { checksImagePushed: false }),
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
      postgres: testPostgres(),
    });
    // cos-checks is deployed, as a plain Worker: no container, no application.
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toBeUndefined();
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    const said = lines.filter((l) =>
      l.includes("demo-checks: this release has no container image"),
    );
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("checks-image environment");

    await upgradeTo(api, installed, await release("1.1.0"));
    expect([...cf.containerApplications.values()].map((a) => a.configuration.image)).toEqual([
      IMAGE("1.1.0"),
    ]);
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toEqual([
      { class_name: "ChecksContainer" },
    ]);
  });

  it("when the token may not use Containers (403 listing), deploys without them, then adds them once it may", async () => {
    const { cf, api } = await setup();
    cf.containersRefused = "all";
    const lines: string[] = [];
    const installed = await installRelease({
      api,
      bundle: await release("1.0.0"),
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
      postgres: testPostgres(),
    });
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toBeUndefined();
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    const said = lines.filter((l) => l.includes("demo-checks: the token may not use Containers"));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("HTTP 403");
    expect(said[0]).toContain("Containers: Edit");

    cf.containersRefused = undefined;
    await upgradeTo(api, installed, await release("1.1.0"));
    expect(cf.containerApplications.size).toBe(1);
  });

  it("when making the application is refused (403), deploys the Worker without it", async () => {
    const { cf, api } = await setup();
    cf.containersRefused = "create";
    const lines: string[] = [];
    await installRelease({
      api,
      bundle: await release("1.0.0"),
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
      postgres: testPostgres(),
    });
    expect(cf.scripts.has("demo-checks")).toBe(true);
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    expect(lines.filter((l) => l.includes("the token may not use Containers"))).toHaveLength(1);
  });

  it("still fails the deploy on any other Containers error", async () => {
    const { cf, api } = await setup();
    // An application of that name tied to another namespace: not a refusal for permission.
    cf.containerApplications.set("app-x", {
      id: "app-x",
      name: "demo-checks-checkscontainer",
      configuration: { image: IMAGE("0.9.0"), instance_type: "standard-1" },
      max_instances: 20,
      durable_objects: { namespace_id: "ns-elsewhere" },
      rollouts: [],
    });
    await expect(
      installRelease({
        api,
        bundle: await release("1.0.0"),
        state: state({ fleet: fleet("live") }),
        secrets,
        fleet: KEYS,
        postgres: testPostgres(),
      }),
    ).rejects.toThrow(/another Durable Object namespace/);
  });

  it("leaves a single-client deployment without cos-checks", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, checks: true })).bundle,
    );
    await installRelease({ api, bundle, state: state(), secrets, postgres: testPostgres() });
    expect(cf.scripts.has("demo-checks")).toBe(false);
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
  });
});
