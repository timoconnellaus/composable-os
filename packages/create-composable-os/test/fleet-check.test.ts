// `cos fleet check --env <e>` (stage 69 step 7) against a fake AWS: the worker's report printed
// PASS, FAIL or SKIP per item, and the exit code: 0 when every item held, 1 on any failure.
import type { Deployment } from "@composable-os/release";
import { fakeAws, packedAnswer } from "@composable-os/release/testing";
import { describe, expect, it } from "vitest";
import { runFleetCommand } from "../src/fleet/run.ts";
import type { Io } from "../src/io.ts";
import type { Deps } from "../src/main.ts";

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
    subnetIds: ["subnet-0abc1234def567890"],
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

async function check(items: { name: string; ok: boolean; skipped?: boolean }[]) {
  const sent: string[] = [];
  const aws = fakeAws({
    box: async (step, script) => {
      sent.push(step);
      expect(script).toContain("composable-staging-worker");
      return packedAnswer({
        report: {
          client: "gym",
          sections: [
            {
              name: "from inside the sandbox function composable-staging-sandbox-gym:3",
              items: items.map((i) => ({ expected: "refused", detail: "what happened", ...i })),
            },
          ],
        },
        notes: [],
      });
    },
  });
  const put = (name: string, value: unknown) =>
    aws.parameters.set(name, { value: JSON.stringify(value), secure: false });
  put("/composable-staging/deployment", deployment);
  put("/composable-staging/settings", {
    environment: "staging",
    domain: "staging.example.dev",
    callbackHostname: "callback.staging.example.dev",
    secretsPublicKey: "public-key",
  });
  put("/composable-staging/release", {
    version: "1.1.0",
    image: "registry/host@sha256:bbb",
    sandbox: { gym: "3" },
    checksVersion: "4",
    at: "2026-12-15T00:00:00.000Z",
    previous: null,
    history: [],
  });
  const lines: string[] = [];
  const io: Io = {
    interactive: false,
    out: (l) => lines.push(l),
    err: (l) => lines.push(`err: ${l}`),
    ask: async () => "",
  };
  const deps: Deps = {
    io,
    redactor: { add: () => {} } as unknown as Deps["redactor"],
    env: {
      AWS_ACCESS_KEY_ID: "AKIDEXAMPLE",
      AWS_SECRET_ACCESS_KEY: "secret",
      COS_AWS_ENDPOINT: "https://aws.test",
    },
    // The command reads SSM alone: every call to the one endpoint is SSM's.
    fetch: ((input: string | URL, init?: RequestInit) =>
      aws.fetch(
        String(input).replace("https://aws.test", "https://ssm.fake.aws"),
        init,
      )) as typeof fetch,
    smokeDelayMs: 0,
  };
  const code = await runFleetCommand(["check", "--env", "staging", "--host", "composable"], deps);
  return { code, lines, sent };
}

describe("cos fleet check", () => {
  it("prints each item and exits 0 when every item held", async () => {
    const { code, lines, sent } = await check([
      { name: "a connection to a public address (1.1.1.1:443)", ok: true },
      { name: "invoke the other fleet's functions", ok: true, skipped: true },
    ]);
    expect(sent).toEqual(["boundary check"]);
    expect(lines).toEqual([
      "Checking composable-staging's sandbox boundary from its worker on the box",
      "composable-staging: the sandbox's boundary, checked through gym's function",
      "  note: composable-live is not installed: no other fleet's doors or functions to try",
      "  from inside the sandbox function composable-staging-sandbox-gym:3",
      "    PASS a connection to a public address (1.1.1.1:443): what happened",
      "    SKIP invoke the other fleet's functions: what happened",
      "Every item held.",
    ]);
    expect(code).toBe(0);
  });

  it("exits 1 on any failure, counting them", async () => {
    const { code, lines } = await check([
      { name: "a lookup of a public name (example.com)", ok: false },
      { name: "the own door with no token", ok: true },
    ]);
    expect(lines).toContain("    FAIL a lookup of a public name (example.com): what happened");
    expect(lines.at(-1)).toBe("err: 1 item FAILED: the boundary does not hold as stage 69 says");
    expect(code).toBe(1);
  });
});
