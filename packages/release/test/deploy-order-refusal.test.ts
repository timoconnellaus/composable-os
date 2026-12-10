// Deploy-order shapes Cloudflare would refuse (COS-70): the engine uploads a new Worker that an
// existing Worker's new version binds early, while staging, and every Worker's new version before
// any Durable Object migration runs. Two shapes need more than that order gives, and no release
// has either yet, so the deploy stops before it uploads anything and says why, rather than fail
// part-way on Cloudflare's refusal. The fake refuses as the real API does.
import { describe, expect, it } from "vitest";
import {
  CloudflareClient,
  type DeploymentState,
  installRelease,
  type ManifestBinding,
  openBundle,
  type ReleaseBundle,
  type WorkerEntry,
} from "../src/index.ts";
import { buildFixtureRelease, FakeCloudflare, testPostgres } from "../src/testing/index.ts";

const ACCOUNT = "acc0000000000000000000000000refu";
const secrets = { "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) } };

function state(): DeploymentState {
  return {
    version: "1.0.0",
    accountId: ACCOUNT,
    hostname: "demo-app.example.workers.dev",
    hostnameMode: "workers.dev",
    identityProvider: "better-auth",
    channel: "stable",
    gatekeepers: [],
    workerNames: {},
    vars: {},
    resources: {},
  };
}

/** A host installed at 1.0.0 (demo-app and demo-runner), and the release to upgrade it to. */
async function installed(
  options: { runnerMigrations?: { tag: string; new_sqlite_classes: string[] }[] } = {},
) {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  const first = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
  await installRelease({ api, bundle: first, state: state(), secrets, postgres: testPostgres() });
  const next = await openBundle(
    (await buildFixtureRelease({ version: "1.1.0", ...options })).bundle,
  );
  return { cf, api, next };
}

const service = (name: string, worker: string): ManifestBinding =>
  ({ type: "service", name, service: worker }) as ManifestBinding;
const durableObject = (name: string, className: string, script?: string): ManifestBinding =>
  ({
    type: "durable_object_namespace",
    name,
    class_name: className,
    ...(script ? { script_name: script } : {}),
  }) as ManifestBinding;

/** The release with its Workers changed: extra bindings on some, and new Workers. */
function changed(
  bundle: ReleaseBundle,
  extraBindings: Record<string, ManifestBinding[]>,
  added: { name: string; bindings: ManifestBinding[]; classes?: string[] }[] = [],
): ReleaseBundle {
  const template = bundle.manifest.workers.find((w) => w.name === "demo-gatekeeper-test");
  if (!template) throw new Error("the fixture has no gatekeeper to copy");
  const workers: WorkerEntry[] = bundle.manifest.workers.map((w) => ({
    ...w,
    bindings: [...w.bindings, ...(extraBindings[w.name] ?? [])],
  }));
  for (const a of added) {
    workers.push({
      ...template,
      name: a.name,
      optional: false,
      shortName: undefined,
      secrets: [],
      bindings: a.bindings,
      durableObjectMigrations: a.classes?.length
        ? [{ tag: "v1", new_sqlite_classes: a.classes }]
        : [],
    });
  }
  return { ...bundle, manifest: { ...bundle.manifest, workers } };
}

/** What a refused deploy must not have written: scripts, versions, Workflows, schedules. */
function account(cf: FakeCloudflare) {
  return JSON.stringify({
    scripts: [...cf.scripts.values()].map((s) => ({
      name: s.name,
      versions: s.versions.map((v) => v.id),
      current: s.current,
      schedules: s.schedules,
      migrationTag: s.migrationTag,
    })),
    workflows: [...cf.workflows.entries()],
  });
}

describe("a new Worker binding another new Worker", () => {
  it("is refused before any upload when it goes more than one level deep, naming the Workers and the binding (examples 1 and 6)", async () => {
    const { cf, api, next } = await installed();
    // demo-runner (existing) binds the new demo-a, which binds the new demo-b, which binds the
    // new demo-c: demo-a would be uploaded early, before demo-b exists.
    const bundle = changed(next, { "demo-runner": [service("A", "demo-a")] }, [
      { name: "demo-a", bindings: [service("B_SERVICE", "demo-b")] },
      { name: "demo-b", bindings: [service("C_SERVICE", "demo-c")] },
      { name: "demo-c", bindings: [] },
    ]);
    const before = account(cf);
    const attempt = installRelease({
      api,
      bundle,
      state: state(),
      secrets,
      postgres: testPostgres(),
    });
    await expect(attempt).rejects.toThrow(/demo-a/);
    const message = await attempt.catch((e: Error) => e.message);
    expect(message).toContain("demo-runner");
    expect(message).toContain("demo-b");
    expect(message).toContain("demo-c");
    expect(message).toContain("B_SERVICE");
    expect(message).toContain("one level deep");
    expect(message).toContain("Nothing was uploaded");
    expect(account(cf)).toBe(before);
  });

  it("deploys as today when the new Workers bind no new Worker below the one uploaded early (example 2)", async () => {
    const { cf, api, next } = await installed();
    // demo-runner (existing) binds the new demo-a, which binds no new Worker; and a new demo-x
    // binds a new demo-y that binds nothing new (no existing Worker binds either, so they are
    // uploaded in order at the switch).
    const bundle = changed(next, { "demo-runner": [service("A", "demo-a")] }, [
      { name: "demo-a", bindings: [] },
      { name: "demo-x", bindings: [service("Y", "demo-y")] },
      { name: "demo-y", bindings: [] },
    ]);
    await installRelease({ api, bundle, state: state(), secrets, postgres: testPostgres() });
    expect(cf.liveBinding("demo-runner", "A")).toMatchObject({ service: "demo-a" });
    expect(cf.liveBinding("demo-x", "Y")).toMatchObject({ service: "demo-y" });
  });

  it("deploys as today a chain of new Workers that no existing Worker binds", async () => {
    const { cf, api, next } = await installed();
    const bundle = changed(next, {}, [
      { name: "demo-a", bindings: [service("B_SERVICE", "demo-b")] },
      { name: "demo-b", bindings: [service("C_SERVICE", "demo-c")] },
      { name: "demo-c", bindings: [] },
    ]);
    await installRelease({ api, bundle, state: state(), secrets, postgres: testPostgres() });
    expect(cf.liveBinding("demo-a", "B_SERVICE")).toMatchObject({ service: "demo-b" });
    expect(cf.liveBinding("demo-b", "C_SERVICE")).toMatchObject({ service: "demo-c" });
  });
});

describe("a Durable Object class an existing owner gains", () => {
  const tally = { runnerMigrations: [{ tag: "v2", new_sqlite_classes: ["Tally"] }] };
  const owns = { "demo-runner": [durableObject("TALLY", "Tally")] };

  it("is refused before any upload when an existing caller's new version binds it, naming the owner, the class and the caller (examples 3 and 6)", async () => {
    const { cf, api, next } = await installed(tally);
    const bundle = changed(next, {
      ...owns,
      "demo-app": [durableObject("TALLY", "Tally", "demo-runner")],
    });
    const before = account(cf);
    const attempt = installRelease({
      api,
      bundle,
      state: state(),
      secrets,
      postgres: testPostgres(),
    });
    await expect(attempt).rejects.toThrow(/Tally/);
    const message = await attempt.catch((e: Error) => e.message);
    expect(message).toContain("demo-runner");
    expect(message).toContain("demo-app");
    expect(message).toContain("TALLY");
    expect(message).toContain("Nothing was uploaded");
    expect(account(cf)).toBe(before);
  });

  it("deploys as today when no existing caller binds the new class (example 4)", async () => {
    const { cf, api, next } = await installed(tally);
    await installRelease({
      api,
      bundle: changed(next, owns),
      state: state(),
      secrets,
      postgres: testPostgres(),
    });
    expect(cf.liveBinding("demo-runner", "TALLY")).toMatchObject({ class_name: "Tally" });
    expect(cf.scripts.get("demo-runner")?.migrationTag).toBe("v2");
  });

  it("deploys as today a brand-new owner an existing caller binds (example 5)", async () => {
    const { cf, api, next } = await installed();
    const bundle = changed(
      next,
      { "demo-app": [durableObject("COUNTER", "Counter", "demo-counter")] },
      [
        {
          name: "demo-counter",
          bindings: [durableObject("COUNTER", "Counter")],
          classes: ["Counter"],
        },
      ],
    );
    await installRelease({ api, bundle, state: state(), secrets, postgres: testPostgres() });
    expect(cf.liveBinding("demo-app", "COUNTER")).toMatchObject({ script_name: "demo-counter" });
    expect(cf.scripts.get("demo-counter")?.migrationTag).toBe("v1");
  });
});

describe("the fake Cloudflare API", () => {
  it("refuses a Durable Object binding to a class its Worker does not define", async () => {
    const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT });
    const api = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: cf.fetch,
    });
    const modules = [{ name: "index.js", type: "esm" as const, bytes: new Uint8Array([1]) }];
    const meta = (bindings: unknown[]) => ({
      main_module: "index.js",
      compatibility_date: "2026-09-04",
      bindings,
    });
    const binds = [
      { type: "durable_object_namespace", name: "X", class_name: "X", script_name: "owner" },
    ];
    await expect(api.putScript(ACCOUNT, "caller", meta(binds), modules)).rejects.toThrow(/owner/);
    await api.putScript(ACCOUNT, "owner", meta([]), modules);
    await expect(api.putScript(ACCOUNT, "caller", meta(binds), modules)).rejects.toThrow(/X/);
    await api.putScript(
      ACCOUNT,
      "owner",
      {
        ...meta([{ type: "durable_object_namespace", name: "X", class_name: "X" }]),
        migrations: { new_tag: "v1", steps: [{ new_sqlite_classes: ["X"] }] },
      },
      modules,
    );
    await api.putScript(ACCOUNT, "caller", meta(binds), modules);
  });
});
