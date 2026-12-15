// `cos fleet check` (stage 69 step 7) against a fake AWS: the request the worker is asked (the
// fleet's closed addresses, the other fleet's doors and functions), the box's script run for real
// with a stand-in for docker (the worker's report passed back packed), and what a failure says.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  type BoundarySection,
  boundaryCheckScript,
  boundaryPassed,
  checkFleetBoundary,
  type Deployment,
  type FleetReleaseRecord,
} from "../src/index.ts";
import { type FakeBoxAnswer, fakeAws } from "../src/testing/index.ts";

// Every id here is made up: no account's.
function deployment(env: "staging" | "live", address: string, ports: number[]): Deployment {
  const name = `composable-${env}`;
  return {
    contract: 2,
    region: "ap-southeast-2",
    box: { instanceId: "i-0123456789abcdef0", privateAddress: address },
    ports: {
      web: ports[0] as number,
      doors: { web: ports[1] as number, worker: ports[2] as number },
      postgres: ports[3] as number,
    },
    buckets: { files: `${name}-files`, backups: `${name}-backups` },
    sandbox: {
      functionPrefix: `${name}-sandbox`,
      securityGroupId: "sg-0abc1234def567890",
      subnetIds: ["subnet-0abc1234def567890"],
      roleArn: `arn:aws:iam::111122223333:role/${name}-sandbox`,
    },
    checks: { functionName: `${name}-checks`, repository: `${name}/checks` },
    cloudfront: {
      fleet: { distributionId: "E2EXAMPLE1ABCD", domain: "d1example.cloudfront.net" },
      clients: null,
    },
    secrets: { path: `/${name}/secret/` },
    image: { repository: `${name}/host` },
    logGroup: `/${name}`,
  };
}

const staging = deployment("staging", "10.40.1.23", [8081, 9081, 9082, 5433]);
const live = deployment("live", "10.40.1.23", [8080, 9071, 9072, 5432]);

function record(sandbox: Record<string, string>): FleetReleaseRecord {
  return {
    version: "1.1.0",
    image: "registry/composable-staging/host@sha256:bbb",
    sandbox,
    checksVersion: "4",
    at: "2026-12-15T00:00:00.000Z",
    previous: null,
    history: [],
  };
}

const passing: BoundarySection[] = [
  {
    name: "from inside the sandbox function composable-staging-sandbox-gym:3",
    items: [
      {
        name: "a connection to a public address (1.1.1.1:443)",
        expected: "refused",
        ok: true,
        detail: "no answer in 3000 ms (dropped)",
      },
    ],
  },
];

/** A stand-in for docker on the box: `inspect` says running, `exec` records and answers. */
const bin = mkdtempSync(join(tmpdir(), "cos-fake-docker-"));
afterAll(() => rmSync(bin, { recursive: true, force: true }));
writeFileSync(
  join(bin, "docker"),
  `#!/usr/bin/env python3
import json, os, sys
if sys.argv[1] == "inspect":
    print(os.environ.get("FAKE_RUNNING", "true"))
    sys.exit(0)
if sys.argv[1] == "exec":
    request = json.load(sys.stdin)
    open(os.environ["FAKE_SEEN"], "w").write(json.dumps({"argv": sys.argv[1:], "request": request}))
    if os.environ.get("FAKE_FAIL"):
        sys.stderr.write("cos boundary-check: the worker answered 500: no client\\n")
        sys.exit(1)
    sys.stdout.write(os.environ["FAKE_REPORT"])
    sys.exit(0)
sys.exit(2)
`,
);
chmodSync(join(bin, "docker"), 0o755);

/** Runs a box script as the box would, with the stand-in docker. */
function onTheBox(script: string, env: Record<string, string> = {}) {
  const seen = join(bin, `seen-${Math.random().toString(36).slice(2)}.json`);
  const run = spawnSync("bash", ["-c", script], {
    encoding: "utf8",
    env: {
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      FAKE_SEEN: seen,
      FAKE_REPORT: JSON.stringify({ client: "gym", sections: passing }),
      ...env,
    },
    timeout: 30_000,
  });
  let asked: { argv: string[]; request: Record<string, unknown> } | null = null;
  try {
    asked = JSON.parse(readFileSync(seen, "utf8"));
  } catch {
    // The worker was not asked.
  }
  return { run, asked };
}

function world(options: { other?: boolean; env?: Record<string, string> } = {}) {
  const asked: { argv: string[]; request: Record<string, unknown> }[] = [];
  const aws = fakeAws({
    box: (step, script): FakeBoxAnswer => {
      if (step !== "boundary check") return { stdout: "", code: 127 };
      const { run, asked: one } = onTheBox(script, options.env);
      if (one) asked.push(one);
      return { stdout: run.stdout, stderr: run.stderr, code: run.status ?? 1 };
    },
  });
  const put = (name: string, value: unknown) =>
    aws.parameters.set(name, { value: JSON.stringify(value), secure: false });
  put("/composable-staging/deployment", staging);
  put("/composable-staging/settings", {
    environment: "staging",
    domain: "staging.example.dev",
    callbackHostname: "callback.staging.example.dev",
    secretsPublicKey: "public-key",
  });
  put("/composable-staging/release", record({ gym: "3", tradie: "2" }));
  if (options.other !== false) {
    put("/composable-live/deployment", live);
    put("/composable-live/release", record({ acme: "7" }));
  }
  const context = {
    api: {
      region: "ap-southeast-2",
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: aws.fetch,
      endpoint: aws.endpoint,
    },
    log: () => {},
    pollMs: 0,
  };
  return { aws, context, asked };
}

describe("cos fleet check", () => {
  it("asks the fleet's worker on the box, naming what must stay closed, and reads its report", async () => {
    const { aws, context, asked } = world();
    const report = await checkFleetBoundary(context, "composable-staging", {
      client: "gym",
      other: "composable-live",
    });
    expect(report.client).toBe("gym");
    expect(report.sections).toEqual(passing);
    expect(boundaryPassed(report)).toBe(true);
    // The worker's container, through the image's own command: never the door or the web port.
    expect(asked[0]?.argv).toEqual([
      "exec",
      "-i",
      "composable-staging-worker",
      "node",
      "/app/apps/app/node/cos.mjs",
      "boundary-check",
    ]);
    const request = asked[0]?.request as {
      client: string;
      closed: { name: string; address: string }[];
      other: unknown;
    };
    expect(request.client).toBe("gym");
    expect(request.closed.filter((c) => !c.name.includes("public listener"))).toEqual([
      { name: "the box's web listener on its private address", address: "10.40.1.23:8081" },
      { name: "the fleet's Postgres", address: "10.40.1.23:5433" },
      { name: "composable-live's web door", address: "10.40.1.23:9071" },
      { name: "composable-live's worker door", address: "10.40.1.23:9072" },
    ]);
    expect(request.other).toEqual({
      sandbox: "composable-live-sandbox-acme",
      checks: "composable-live-checks",
    });
    // Off EC2 the box's public address is not found: said, not hidden.
    if (!request.closed.some((c) => c.name.includes("public listener"))) {
      expect(report.notes.join("\n")).toMatch(/public listener was not tried/);
    }
    // One SSM command, and nothing changed: no parameter written, no function touched.
    expect(aws.calls.filter((c) => c.includes("PutParameter") || c.startsWith("lambda"))).toEqual(
      [],
    );
  });

  it("says when there is no other fleet, and refuses a client with no function", async () => {
    const { context, asked } = world({ other: false });
    const report = await checkFleetBoundary(context, "composable-staging", {
      other: "composable-live",
      conformance: false,
    });
    expect(report.notes).toContain(
      "composable-live is not installed: no other fleet's doors or functions to try",
    );
    expect(asked[0]?.request).toMatchObject({ other: null, conformance: false });
    expect(asked[0]?.request.client).toBeUndefined();
    await expect(
      checkFleetBoundary(context, "composable-staging", { client: "nobody", other: null }),
    ).rejects.toThrow(/nobody has no sandbox function/);
  });

  it("fails with what the box said when the worker refuses or is not running", async () => {
    const refused = world({ env: { FAKE_FAIL: "1" } });
    await expect(
      checkFleetBoundary(refused.context, "composable-staging", { other: null }),
    ).rejects.toThrow(/the worker answered 500: no client/);
    const stopped = world({ env: { FAKE_RUNNING: "false" } });
    await expect(
      checkFleetBoundary(stopped.context, "composable-staging", { other: null }),
    ).rejects.toThrow(/composable-staging-worker\) is not running/);
  });

  it("counts a skipped item as no failure, and any other as one", () => {
    const item = { name: "x", expected: "refused" as const, detail: "" };
    expect(
      boundaryPassed({ sections: [{ name: "s", items: [{ ...item, ok: false, skipped: true }] }] }),
    ).toBe(true);
    expect(boundaryPassed({ sections: [{ name: "s", items: [{ ...item, ok: false }] }] })).toBe(
      false,
    );
  });

  it("is bash that parses", () => {
    const script = boundaryCheckScript("composable-staging", staging, {
      closed: [{ name: "it's quoted", address: "10.0.0.1:1" }],
      other: null,
    });
    const parsed = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
    expect(parsed.stderr).toBe("");
  });
});
