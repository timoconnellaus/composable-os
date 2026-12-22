// The AWS deploy engine against a fake AWS (stage 70 step 4): install and upgrade, every step's
// refusal, and a fleet with no payments settings at all (the owner, 2026-12-15).
import { describe, expect, it } from "vitest";
import {
  type Deployment,
  FLEET_SECRETS,
  FleetDeployError,
  type FleetSettings,
  installFleet,
  lambdaCodeSha256,
  RESULT_LINE,
  type ReleaseManifest,
  upgradeFleet,
} from "../src/index.ts";
import {
  addFakeFunction,
  type FakeAws,
  type FakeBoxAnswer,
  fakeAws,
  putFakeImage,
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
const sandboxVpc = {
  subnetIds: deployment.sandbox.subnetIds,
  securityGroupIds: [deployment.sandbox.securityGroupId],
};
const settings: Omit<FleetSettings, "secretsPublicKey"> = {
  environment: "staging",
  domain: "staging.example.dev",
  callbackHostname: "callback.staging.example.dev",
};
const result = (value: unknown): FakeBoxAnswer => ({
  stdout: `some output\n${RESULT_LINE}${JSON.stringify(value)}\n`,
});

interface BoxState {
  clients: string[];
  version: string | null;
  /** The variables the settings step was given, by key, as the box would write them. */
  vars: Record<string, string>;
  required: string[];
  problems: string[];
  failMigrationOf: string | null;
  failRestart: boolean;
  /** Each client's pending breaking migrations, as the operator's preflight names them. */
  breaking?: string[];
}

/** The box as the tests see it: each step answers from `state`. */
function box(aws: () => FakeAws, state: BoxState) {
  return (step: string, script: string): FakeBoxAnswer => {
    if (step === "preflight")
      return result({ ok: !state.problems.length, problems: state.problems });
    if (step === "pull") return result({ ok: true });
    if (step === "stop") return result({ ok: true });
    if (step === "settings") {
      const literal = /config = json\.loads\((.*)\)\n/.exec(script)?.[1] ?? "";
      const config = JSON.parse(JSON.parse(literal)) as {
        vars: Record<string, string>;
        prefix: string;
        required: string[];
      };
      state.vars = config.vars;
      state.required = config.required;
      const missing = config.required.filter((s) => !aws().parameters.has(`${config.prefix}${s}`));
      if (missing.length) return { ...result({ ok: false, missing, multiline: [] }), code: 3 };
      return result({ ok: true, host: Object.keys(config.vars), connections: ["CONNECTIONS_KEY"] });
    }
    if (step === "operator prepare") return result({ ok: true, result: { database: "made" } });
    if (step === "operator preflight") {
      return result({
        ok: true,
        result: {
          clients: state.clients.map((client) => ({
            client,
            schema: true,
            unknownMigrations: [],
            pending: state.breaking ?? [],
            breaking: state.breaking ?? [],
            incompatible: [],
          })),
        },
      });
    }
    if (step === "operator migrate") {
      const clients = state.clients.map((client) => ({
        client,
        failed: client === state.failMigrationOf ? { name: "0002_x.sql", error: "boom" } : null,
      }));
      const ok = clients.every((c) => !c.failed);
      return { ...result({ ok, result: { clients } }), code: ok ? 0 : 1 };
    }
    if (step === "restart") {
      const version = /"version":"([^"]+)"/.exec(script)?.[1] ?? null;
      if (state.failRestart) {
        return {
          ...result({ ok: false, health: null, active: { [`cos-${name}-web.service`]: "failed" } }),
          code: 4,
        };
      }
      state.version = version;
      return result({ ok: true, health: { version }, active: {} });
    }
    return { stdout: "", code: 127 };
  };
}

async function fleet(options: { clients?: string[] } = {}) {
  const state: BoxState = {
    clients: options.clients ?? [],
    version: null,
    vars: {},
    required: [],
    problems: [],
    failMigrationOf: null,
    failRestart: false,
  };
  let aws: FakeAws | null = null;
  aws = fakeAws({ box: box(() => aws as FakeAws, state) });
  aws.parameters.set(`/${name}/deployment`, { value: JSON.stringify(deployment), secure: false });
  aws.parameters.set(`/${name}/secret/postgres`, { value: "pg-password", secure: true });
  addFakeFunction(aws, deployment.checks.functionName);
  const edge: string[] = [];
  const context = {
    api: {
      region: deployment.region,
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: aws.fetch,
      endpoint: aws.endpoint,
    },
    log: () => {},
    source: () => ({ origin: "https://source.fake.aws" }),
    pollMs: 0,
    now: () => new Date("2026-12-15T00:00:00Z"),
    // CloudFront: answers with what the box runs.
    smokeFetch: (async (url: string) => {
      edge.push(String(url));
      return Response.json({ status: "ok", version: state.version });
    }) as unknown as typeof fetch,
  };
  return { aws, state, context, edge };
}

async function release(
  aws: FakeAws,
  version: string,
  options: { sandbox?: Uint8Array; checks?: boolean } = {},
) {
  const digest = await putFakeImage(aws, "source", "acme/products-host", [
    new TextEncoder().encode(`host ${version}`),
  ]);
  const checksDigest = options.checks
    ? await putFakeImage(aws, "source", "acme/checks", [new TextEncoder().encode("checks")])
    : null;
  const manifest = {
    version,
    contract: 2,
    extensionContract: { version: 1, supported: [1] },
    image: {
      registry: "source.fake.aws",
      repository: "acme/products-host",
      digest,
      platforms: { "linux/arm64": digest },
    },
    ...(options.sandbox
      ? {
          sandbox: {
            file: "sandbox.zip",
            sha256: "0".repeat(64),
            size: options.sandbox.length,
          },
        }
      : {}),
    ...(checksDigest
      ? { checks: { repository: "source.fake.aws/acme/checks", digest: checksDigest } }
      : {}),
  } as unknown as ReleaseManifest;
  return { manifest, sandboxPackage: options.sandbox ?? null };
}

const newSecrets = async () => ({
  secrets: Object.fromEntries(FLEET_SECRETS.map((s) => [s, `${s.toLowerCase()}-value`])),
  secretsPublicKey: "public-key",
});

async function refusal(promise: Promise<unknown>): Promise<FleetDeployError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof FleetDeployError) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("cos fleet install on AWS", () => {
  it("installs a fleet with no payments settings: preflight and smoke pass", async () => {
    const { aws, state, context, edge } = await fleet();
    const bundle = await release(aws, "1.0.0");
    const done = await installFleet(context, { name, bundle, settings, newSecrets });

    expect(done).toMatchObject({ version: "1.0.0", previous: null, failedClients: [] });
    expect(done.image).toBe(
      `${aws.registryHost}/composable-staging/host@${bundle.manifest.image?.digest}`,
    );
    // Nothing of payments anywhere: not a secret made or required, not a setting written.
    const everything = JSON.stringify([
      ...aws.parameters.keys(),
      state.vars,
      state.required,
      aws.commands.map((c) => c.script),
    ]);
    expect(everything).not.toMatch(/STRIPE|PAYMENT/i);
    // The steps, in order: nothing on the box changes before the restart.
    expect(aws.commands.map((c) => c.step)).toEqual([
      "preflight",
      "pull",
      "settings",
      "operator prepare",
      "operator preflight",
      "settings",
      "operator migrate",
      "restart",
    ]);
    expect(edge).toEqual(["https://callback.staging.example.dev/api/health", expect.any(String)]);
    // The fleet's secrets, made once as SecureStrings; the settings and the record written.
    for (const s of FLEET_SECRETS) {
      expect(aws.parameters.get(`/${name}/secret/${s}`)).toMatchObject({ secure: true });
    }
    expect(JSON.parse(aws.parameters.get(`/${name}/settings`)?.value ?? "")).toEqual({
      ...settings,
      secretsPublicKey: "public-key",
    });
    const record = JSON.parse(aws.parameters.get(`/${name}/release`)?.value ?? "");
    expect(record).toMatchObject({ version: "1.0.0", previous: null, history: [] });
    // The image copied into the fleet's repository, by digest.
    expect(
      aws.registries.target
        .get("composable-staging/host")
        ?.has(`manifest:${bundle.manifest.image?.digest}`),
    ).toBe(true);
    expect(state.vars).toMatchObject({
      COS_HOST_ENVIRONMENT: "staging",
      COS_RELEASE_VERSION: "1.0.0",
      APP_ORIGIN: "https://staging.example.dev",
      COS_BUCKET: "composable-staging-files",
      COS_SANDBOX_FUNCTION_PREFIX: "composable-staging-sandbox",
    });
  });

  it("runs the containers as the module set the box up", async () => {
    const { aws, context } = await fleet();
    await installFleet(context, {
      name,
      bundle: await release(aws, "1.0.0"),
      settings,
      newSecrets,
    });
    const restart = aws.commands.find((c) => c.step === "restart")?.script ?? "";
    expect(restart).toContain("--network cos-composable-staging");
    expect(restart).toContain("--user 1000:1000");
    expect(restart).toContain("--log-driver awslogs");
    expect(restart).toContain("--log-opt awslogs-group=/composable-staging");
    expect(restart).toContain("-v /srv/cos/composable-staging/aws:/run/cos/aws:ro");
    expect(restart).toContain("-p 8081:8081");
    const pull = aws.commands.find((c) => c.step === "pull")?.script ?? "";
    expect(pull).toContain(`aws ecr get-login-password | docker login '${aws.registryHost}'`);
    // No secret travels in a command: SSM keeps a command's text.
    for (const c of aws.commands) {
      expect(c.script).not.toContain("pg-password");
      expect(c.script).not.toContain("cos_root_key-value");
    }
  });

  it("never re-keys a fleet: only the missing secrets are made", async () => {
    const { aws, context } = await fleet();
    aws.parameters.set(`/${name}/secret/BETTER_AUTH_SECRET`, { value: "kept", secure: true });
    await installFleet(context, {
      name,
      bundle: await release(aws, "1.0.0"),
      settings,
      newSecrets,
    });
    expect(aws.parameters.get(`/${name}/secret/BETTER_AUTH_SECRET`)?.value).toBe("kept");
    // A private key with no public key on record is refused, not made again.
    const other = await fleet();
    other.aws.parameters.set(`/${name}/secret/COS_SECRETS_PRIVATE_KEY`, {
      value: "old",
      secure: true,
    });
    const error = await refusal(
      installFleet(other.context, {
        name,
        bundle: await release(other.aws, "1.0.0"),
        settings,
        newSecrets,
      }),
    );
    expect(error.problems[0]).toMatch(
      /COS_SECRETS_PRIVATE_KEY but no \/composable-staging\/settings/,
    );
  });

  it("refuses before changing anything", async () => {
    const { aws, state, context } = await fleet();
    const bundle = await release(aws, "1.0.0");
    // Settings that do not fit the fleet distribution.
    let error = await refusal(
      installFleet(context, {
        name,
        bundle,
        settings: { ...settings, callbackHostname: "callback.elsewhere.dev" },
        newSecrets,
      }),
    );
    expect(error.problems[0]).toMatch(/must be under the fleet's domain/);
    // The box without what the module gives.
    state.problems = ["the box has no Docker network cos-composable-staging"];
    error = await refusal(installFleet(context, { name, bundle, settings, newSecrets }));
    expect(error.step).toBe("preflight");
    expect(error.problems).toEqual(state.problems);
    expect(aws.commands.map((c) => c.step)).toEqual(["preflight"]);
    // No Postgres password: the module has not set the box up.
    aws.parameters.delete(`/${name}/secret/postgres`);
    error = await refusal(installFleet(context, { name, bundle, settings, newSecrets }));
    expect(error.problems[0]).toMatch(/secret\/postgres is missing/);
    // A contract 1 parameter.
    aws.parameters.set(`/${name}/deployment`, {
      value: JSON.stringify({ ...deployment, contract: 1 }),
      secure: false,
    });
    await expect(installFleet(context, { name, bundle, settings, newSecrets })).rejects.toThrow(
      /meets contract 1; this release runs on contract 2/,
    );
    expect(aws.parameters.has(`/${name}/release`)).toBe(false);
  });

  it("refuses a fleet already installed", async () => {
    const { aws, context } = await fleet();
    await installFleet(context, {
      name,
      bundle: await release(aws, "1.0.0"),
      settings,
      newSecrets,
    });
    const error = await refusal(
      installFleet(context, { name, bundle: await release(aws, "1.0.1"), settings, newSecrets }),
    );
    expect(error.problems[0]).toMatch(/runs 1.0.0 already: use cos fleet upgrade/);
  });
});

describe("cos fleet upgrade on AWS", () => {
  async function installed(clients: string[]) {
    const f = await fleet({ clients });
    await installFleet(f.context, {
      name,
      bundle: await release(f.aws, "1.0.0"),
      settings,
      newSecrets,
    });
    f.aws.commands.length = 0;
    return f;
  }

  it("gives every client's sandbox function the release's package and a version", async () => {
    const { aws, state, context } = await installed(["acme", "bolt", "cove"]);
    addFakeFunction(aws, "composable-staging-sandbox-acme", sandboxVpc);
    // A function whose network drifted: put back, the network sent with the change.
    const bolt = addFakeFunction(aws, "composable-staging-sandbox-bolt");
    const zip = new TextEncoder().encode("PK sandbox 1.1.0");
    const done = await upgradeFleet(context, {
      name,
      bundle: await release(aws, "1.1.0", { sandbox: zip, checks: true }),
    });
    expect(done).toMatchObject({
      version: "1.1.0",
      previous: "1.0.0",
      sandbox: { acme: "1", bolt: "1" },
      sandboxMissing: ["cove"],
      checksVersion: "1",
    });
    const sha = await lambdaCodeSha256(zip);
    expect(aws.functions.get("composable-staging-sandbox-acme")?.codeSha256).toBe(sha);
    expect(bolt.vpc).toEqual(sandboxVpc);
    expect(bolt.configurationChanges).toEqual([
      {
        VpcConfig: {
          SubnetIds: deployment.sandbox.subnetIds,
          SecurityGroupIds: [deployment.sandbox.securityGroupId],
        },
      },
    ]);
    expect(JSON.parse(state.vars.COS_SANDBOX_VERSIONS ?? "")).toEqual({ acme: "1", bolt: "1" });
    expect(state.vars.COS_CHECKS_VERSION).toBe("1");
    expect(aws.functions.get("composable-staging-checks")?.imageUri).toMatch(
      new RegExp(`^${aws.registryHost}/composable-staging/checks@sha256:`),
    );
    const record = JSON.parse(aws.parameters.get(`/${name}/release`)?.value ?? "");
    expect(record.previous).toMatchObject({ version: "1.0.0" });
    expect(record.history).toEqual([{ version: "1.0.0", at: "2026-12-15T00:00:00.000Z" }]);
  });

  it("stops the processes before a breaking migration and records it", async () => {
    const { aws, state, context } = await installed(["acme"]);
    state.breaking = ["1800_drop_old.sql"];
    const done = await upgradeFleet(context, { name, bundle: await release(aws, "1.1.0") });
    expect(done.breaking).toEqual(["1800_drop_old.sql"]);
    const steps = aws.commands.map((c) => c.step);
    expect(steps.indexOf("stop")).toBeGreaterThan(-1);
    expect(steps.indexOf("stop")).toBeLessThan(steps.indexOf("operator migrate"));
    const record = JSON.parse(aws.parameters.get(`/${name}/release`)?.value ?? "");
    expect(record.breaking).toEqual(["1800_drop_old.sql"]);
  });

  it("says what stops the fleet's mail, without refusing the deploy (stage 71 step 5)", async () => {
    const { aws, context } = await installed(["acme"]);
    aws.parameters.set(`/${name}/deployment`, {
      value: JSON.stringify({
        ...deployment,
        contract: 3,
        mail: { domain: "staging.example.dev" },
      }),
      secure: false,
    });
    aws.sesProduction = false;
    const done = await upgradeFleet(context, { name, bundle: await release(aws, "1.1.0") });
    expect(done.mail).toEqual([
      expect.stringMatching(/sandbox in ap-southeast-2/),
      expect.stringMatching(/no identity for the fleet's mail domain staging\.example\.dev/),
    ]);
    aws.sesProduction = true;
    aws.identities.set("staging.example.dev", {
      tags: { "cos-fleet": name },
      verified: true,
      tokens: ["a"],
      mailFrom: "mail.staging.example.dev",
    });
    const again = await upgradeFleet(context, {
      name,
      bundle: await release(aws, "1.1.0"),
      again: true,
    });
    expect(again.mail).toEqual([]);
  });

  it("goes on past one client's failed migration, naming it", async () => {
    const { aws, state, context } = await installed(["acme", "bolt"]);
    state.failMigrationOf = "bolt";
    const done = await upgradeFleet(context, { name, bundle: await release(aws, "1.1.0") });
    expect(done.failedClients).toEqual(["bolt"]);
    expect(state.version).toBe("1.1.0");
  });

  it("refuses an older or the same version, a missing secret, and a failed restart", async () => {
    const { aws, state, context } = await installed([]);
    let error = await refusal(upgradeFleet(context, { name, bundle: await release(aws, "0.9.0") }));
    expect(error.problems[0]).toMatch(/runs 1.0.0, newer than 0.9.0/);
    error = await refusal(upgradeFleet(context, { name, bundle: await release(aws, "1.0.0") }));
    expect(error.problems[0]).toMatch(/--again/);
    await upgradeFleet(context, { name, bundle: await release(aws, "1.0.0"), again: true });

    aws.parameters.delete(`/${name}/secret/CONNECTIONS_KEY`);
    error = await refusal(upgradeFleet(context, { name, bundle: await release(aws, "1.1.0") }));
    expect(error.problems).toEqual([
      "the secret /composable-staging/secret/CONNECTIONS_KEY is missing",
    ]);
    aws.parameters.set(`/${name}/secret/CONNECTIONS_KEY`, { value: "k", secure: true });

    state.failRestart = true;
    error = await refusal(upgradeFleet(context, { name, bundle: await release(aws, "1.1.0") }));
    expect(error.step).toBe("restart");
    expect(error.problems).toContain("cos-composable-staging-web.service: failed");
    // The record still names what ran before.
    expect(JSON.parse(aws.parameters.get(`/${name}/release`)?.value ?? "").version).toBe("1.0.0");
  });

  it("names a smoke check that the box passes and CloudFront does not", async () => {
    const { aws, context } = await installed([]);
    const error = await refusal(
      upgradeFleet(
        {
          ...context,
          smokeFetch: (async () => new Response("no", { status: 502 })) as unknown as typeof fetch,
        },
        { name, bundle: await release(aws, "1.1.0") },
      ),
    );
    expect(error.step).toBe("smoke");
    expect(error.problems[1]).toMatch(/CloudFront \(d1example.cloudfront.net\) did not/);
  });

  it("refuses a fleet never installed", async () => {
    const { aws, context } = await fleet();
    const error = await refusal(
      upgradeFleet(context, { name, bundle: await release(aws, "1.0.0") }),
    );
    expect(error.problems[0]).toMatch(/use cos fleet install/);
  });
});

describe("the box's scripts", () => {
  it("are bash that parses, and preflight reads the module's ownership", async () => {
    const { spawnSync } = await import("node:child_process");
    const { aws, context } = await fleet({ clients: ["acme"] });
    await installFleet(context, {
      name,
      bundle: await release(aws, "1.0.0"),
      settings,
      newSecrets,
    });
    for (const { step, script } of aws.commands) {
      const parsed = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
      expect(parsed.stderr, step).toBe("");
      expect(parsed.status, step).toBe(0);
    }
    const preflight = aws.commands[0]?.script ?? "";
    expect(preflight).toContain("must be group 1000 with group read and search (0750)");
    expect(preflight).toContain("must be group 1000 and group-readable (0440)");
  });
});
