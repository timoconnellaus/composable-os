// What `cos` does to a fleet on AWS beyond a deploy (stage 70 step 5), against a fake AWS: the
// operator reached through SSM, each client's own sandbox function, rollback and status.
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  BoxOperatorError,
  boxOperatorActions,
  boxRegistry,
  type Deployment,
  FleetDeployError,
  type FleetReleaseRecord,
  type FleetSettings,
  fleetStatus,
  openFleet,
  operatorCallScript,
  placeClientSandbox,
  RESULT_LINE,
  removeClientSandbox,
  rollbackFleet,
  rollbackScript,
  sandboxVersionsScript,
  statusScript,
  stopScript,
} from "../src/index.ts";
import {
  type FakeAws,
  type FakeBoxAnswer,
  fakeAws,
  operatorCallOf,
  packedAnswer,
} from "../src/testing/index.ts";

const name = "composable-staging";
// Every id here is made up: no account's.
const deployment: Deployment = {
  contract: 2,
  region: "ap-southeast-2",
  box: { instanceId: "i-0123456789abcdef0", privateAddress: "10.40.1.23" },
  ports: { web: 8081, doors: { web: 9081, worker: 9082 }, postgres: 5433 },
  buckets: { files: "composable-staging-files", backups: "composable-staging-backups" },
  sandbox: {
    functionPrefix: "composable-staging-sandbox",
    securityGroupId: "sg-0abc1234def567890",
    subnetIds: ["subnet-0abc1234def567890", "subnet-0abc1234def567891"],
    roleArn: "arn:aws:iam::111122223333:role/composable-staging-sandbox",
  },
  checks: { functionName: "composable-staging-checks", repository: "composable-staging/checks" },
  cloudfront: {
    fleet: { distributionId: "E2EXAMPLE1ABCD", domain: "d1example.cloudfront.net" },
    clients: null,
  },
  secrets: { path: "/composable-staging/secret/" },
  image: { repository: "composable-staging/host" },
  logGroup: "/composable-staging",
};
const settings: FleetSettings = {
  environment: "staging",
  domain: "staging.example.dev",
  callbackHostname: "callback.staging.example.dev",
  secretsPublicKey: "public-key",
};
const result = (value: unknown): FakeBoxAnswer => ({
  stdout: `${RESULT_LINE}${JSON.stringify(value)}\n`,
});

function record(over: Partial<FleetReleaseRecord> = {}): FleetReleaseRecord {
  return {
    version: "1.1.0",
    image: "registry/composable-staging/host@sha256:bbb",
    sandbox: {},
    checksVersion: null,
    at: "2026-12-14T00:00:00.000Z",
    previous: {
      version: "1.0.0",
      image: "registry/composable-staging/host@sha256:aaa",
      sandbox: {},
      checksVersion: null,
      at: "2026-12-13T00:00:00.000Z",
    },
    history: [{ version: "1.0.0", at: "2026-12-13T00:00:00.000Z" }],
    ...over,
  };
}

type Operator = (call: { command: string; args: string[]; input: string }) => unknown;

function fleet(options: { record?: FleetReleaseRecord | null; operator?: Operator } = {}) {
  const sent: { command: string; args: string[]; input: string }[] = [];
  const steps: string[] = [];
  let running = options.record === undefined ? "1.1.0" : (options.record?.version ?? null);
  const aws: FakeAws = fakeAws({
    box: async (step, script) => {
      steps.push(step);
      const call = operatorCallOf(script);
      if (call) {
        sent.push(call);
        return packedAnswer(options.operator?.(call) ?? { ok: true, result: {} });
      }
      if (step === "sandbox versions") return result({ ok: true, health: { version: running } });
      if (step === "rollback") {
        running = /"version":"([^"]+)"/.exec(script)?.[1] ?? running;
        return result({ ok: true, health: { version: running } });
      }
      if (step === "status") {
        return result({
          ok: true,
          units: { [`cos-${name}-web.service`]: "active" },
          containers: { [`${name}-web`]: "Up 2 hours" },
          previous: true,
          disk: { totalBytes: 20 * 1024 ** 3, freeBytes: 12 * 1024 ** 3 },
        });
      }
      return { stdout: "", code: 127 };
    },
  });
  aws.parameters.set(`/${name}/deployment`, { value: JSON.stringify(deployment), secure: false });
  aws.parameters.set(`/${name}/settings`, { value: JSON.stringify(settings), secure: false });
  const rec = options.record === undefined ? record() : options.record;
  if (rec) aws.parameters.set(`/${name}/release`, { value: JSON.stringify(rec), secure: false });
  const edge: string[] = [];
  const context = {
    api: {
      region: deployment.region,
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: aws.fetch,
      endpoint: aws.endpoint,
    },
    log: () => {},
    pollMs: 0,
    now: () => new Date("2026-12-15T00:00:00Z"),
    smokeFetch: (async (url: string) => {
      edge.push(String(url));
      return Response.json({ status: "ok", version: running });
    }) as unknown as typeof fetch,
  };
  const stored = () =>
    JSON.parse(aws.parameters.get(`/${name}/release`)?.value ?? "null") as FleetReleaseRecord;
  return { aws, context, sent, steps, edge, stored };
}

async function refusal(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a refusal");
}

describe("the operator on the box, through SSM", () => {
  it("runs a registry statement on the box and reads its rows, bytes and all", async () => {
    const { context, sent } = fleet({
      operator: () => ({
        ok: true,
        result: {
          answers: [
            { results: [{ id: "gym", key: { $bytes: btoa("\u0001\u0002") } }], changes: 0 },
          ],
        },
      }),
    });
    const open = await openFleet(context, name);
    const registry = boxRegistry(open.operator);
    const row = await registry
      .prepare("SELECT id, key FROM core_clients WHERE id = ?")
      .bind("gym")
      .first<{ id: string; key: Uint8Array }>();
    expect(row?.id).toBe("gym");
    expect([...(row?.key ?? [])]).toEqual([1, 2]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.command).toBe("registry");
    expect(JSON.parse(sent[0]?.input ?? "")).toEqual({
      batch: false,
      statements: [{ sql: "SELECT id, key FROM core_clients WHERE id = ?", values: ["gym"] }],
    });
  });

  it("sends a batch as one call, its bytes encoded", async () => {
    const { context, sent } = fleet();
    const registry = boxRegistry((await openFleet(context, name)).operator);
    await registry.batch([
      registry.prepare("INSERT INTO a VALUES (?)").bind(new Uint8Array([7])),
      registry.prepare("DELETE FROM b"),
    ]);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]?.input ?? "")).toEqual({
      batch: true,
      statements: [
        { sql: "INSERT INTO a VALUES (?)", values: [{ $bytes: btoa("\u0007") }] },
        { sql: "DELETE FROM b", values: [] },
      ],
    });
  });

  it("says what the operator refused", async () => {
    const { context } = fleet({ operator: () => ({ ok: false, error: "no such client: gym" }) });
    const open = await openFleet(context, name);
    const error = await refusal(open.operator.call("op", [], "{}"));
    expect(error).toBeInstanceOf(BoxOperatorError);
    expect(error.message).toBe("no such client: gym");
  });

  it("sends the release's own migrations by name only, and refuses other files", async () => {
    const { context, sent } = fleet({ operator: () => ({ ok: true, result: { done: true } }) });
    const open = await openFleet(context, name);
    const actions = boxOperatorActions(open.operator, ["0001_a.sql", "0002_b.sql"]);
    await actions.op("migrate", {
      client: "gym",
      migrations: [{ name: "0001_a.sql" }, { name: "0002_b.sql" }],
    });
    expect(JSON.parse(sent[0]?.input ?? "")).toEqual({
      action: "migrate",
      client: "gym",
      migrations: "release",
    });
    const error = await refusal(
      actions.op("migrate", { client: "gym", migrations: [{ name: "0001_a.sql" }] }),
    );
    expect(error.message).toMatch(/not the running release's own/);
    expect(sent).toHaveLength(1);
  });

  it("refuses a fleet not installed", async () => {
    const { context } = fleet({ record: null });
    const error = await refusal(openFleet(context, name));
    expect(error).toBeInstanceOf(FleetDeployError);
    expect(error.message).toMatch(/not installed/);
  });
});

describe("a client's own sandbox function", () => {
  const zip = new TextEncoder().encode("sandbox package");

  it("makes none when the release carries no sandbox, and says so", async () => {
    const { aws, context } = fleet();
    const open = await openFleet(context, name);
    const said = await placeClientSandbox(context, open, "gym", null);
    expect(said.join("\n")).toMatch(/no sandbox function made for gym/);
    expect(aws.functions.size).toBe(0);
  });

  it("makes the function in the fleet's subnets, its log group, and gives the processes its version", async () => {
    const { aws, context, steps, stored } = fleet();
    const open = await openFleet(context, name);
    const said = await placeClientSandbox(context, open, "gym", zip);
    const fn = aws.functions.get("composable-staging-sandbox-gym");
    expect(fn?.vpc).toEqual({
      subnetIds: deployment.sandbox.subnetIds,
      securityGroupIds: [deployment.sandbox.securityGroupId],
    });
    expect(fn?.created).toMatchObject({ Role: deployment.sandbox.roleArn });
    expect(aws.logGroups.get("/aws/lambda/composable-staging-sandbox-gym")).toMatchObject({
      retention: 30,
      tags: { "cos-fleet": name, "cos-client": "gym" },
    });
    expect(steps).toEqual(["sandbox versions"]);
    expect(stored().sandbox).toEqual({ gym: "1" });
    expect(said.join("\n")).toMatch(/restarted/);

    // Again: nothing made, nothing restarted.
    const again = await placeClientSandbox(context, await openFleet(context, name), "gym", zip);
    expect(steps).toEqual(["sandbox versions"]);
    expect(again.join("\n")).not.toMatch(/made|restarted/);
  });

  it("deletes the function and its log group with the client", async () => {
    const { aws, context, stored } = fleet();
    await placeClientSandbox(context, await openFleet(context, name), "gym", zip);
    const said = await removeClientSandbox(context, await openFleet(context, name), "gym");
    expect(aws.functions.has("composable-staging-sandbox-gym")).toBe(false);
    expect(aws.logGroups.has("/aws/lambda/composable-staging-sandbox-gym")).toBe(false);
    expect(stored().sandbox).toEqual({});
    expect(said).toEqual([
      "sandbox function composable-staging-sandbox-gym deleted",
      "log group /aws/lambda/composable-staging-sandbox-gym deleted",
    ]);
  });
});

describe("cos fleet rollback and status", () => {
  it("restarts the release before and records it as running", async () => {
    const { context, steps, stored } = fleet();
    const done = await rollbackFleet(context, name);
    expect(done).toMatchObject({ from: "1.1.0", to: "1.0.0" });
    expect(steps).toEqual(["rollback"]);
    const now = stored();
    expect(now.version).toBe("1.0.0");
    expect(now.previous?.version).toBe("1.1.0");
    expect(now.history[0]).toEqual({ version: "1.1.0", at: "2026-12-14T00:00:00.000Z" });
  });

  it("refuses across a breaking migration, and with no release before", async () => {
    const breaking = fleet({ record: record({ breaking: ["1800_drop_x.sql"] }) });
    const error = await refusal(rollbackFleet(breaking.context, name));
    expect(error.message).toMatch(/1800_drop_x\.sql/);
    expect(breaking.steps).toEqual([]);

    const first = fleet({ record: record({ previous: null }) });
    expect((await refusal(rollbackFleet(first.context, name))).message).toMatch(
      /no release before/,
    );
  });

  it("reads the box, the backups and the health", async () => {
    const { aws, context } = fleet();
    aws.objects.set(deployment.buckets.backups, [
      {
        key: "walg/basebackups_005/base_1_backup_stop_sentinel.json",
        at: "2026-12-14T01:00:00.000Z",
      },
      {
        key: "walg/basebackups_005/base_2_backup_stop_sentinel.json",
        at: "2026-12-15T01:00:00.000Z",
      },
      { key: "dumps/2026-12-14/cos.dump", at: "2026-12-14T02:00:00.000Z" },
    ]);
    const status = await fleetStatus(context, name);
    expect(status.release?.version).toBe("1.1.0");
    expect(status.box.units).toEqual({ [`cos-${name}-web.service`]: "active" });
    expect(status.box.disk).toEqual({ totalBytes: 20 * 1024 ** 3, freeBytes: 12 * 1024 ** 3 });
    expect(status.backups.base).toBe("2026-12-15T01:00:00.000Z");
    expect(status.backups.dump).toBe("2026-12-14T02:00:00.000Z");
    expect(status.health.ok).toBe(true);
  });
});

describe("the box's scripts for the client commands", () => {
  it("are bash that parses", () => {
    const scripts = {
      call: operatorCallScript(name, "registry/host@sha256:bbb", {
        command: "registry",
        input: JSON.stringify({
          batch: false,
          statements: [{ sql: "SELECT 'it''s'", values: [] }],
        }),
      }),
      versions: sandboxVersionsScript({
        name,
        deployment,
        settings,
        version: "1.1.0",
        sandbox: { gym: "3" },
      }),
      status: statusScript(name),
      rollback: rollbackScript(name, deployment, settings, {
        version: "1.0.0",
        image: "registry/host@sha256:aaa",
      }),
      stop: stopScript(name),
    };
    for (const [step, script] of Object.entries(scripts)) {
      const parsed = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
      expect(parsed.stderr, step).toBe("");
      expect(parsed.status, step).toBe(0);
    }
    expect(operatorCallOf(scripts.call)?.command).toBe("registry");
  });
});
