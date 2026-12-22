import { readFileSync } from "node:fs";
import { CLIENT_ID_LENGTH } from "@composable-os/db/registry";
import { describe, expect, it } from "vitest";
import { CLIENT_ID_MAX } from "../src/deployment-contract.ts";
import {
  DEPLOYMENT_CONTRACT,
  DEPLOYMENT_CONTRACT_SCHEMA_FILE,
  type Deployment,
  DeploymentContractError,
  deploymentContractJsonSchema,
  deploymentParameterName,
  fleetCredentialsFile,
  fleetDirectory,
  fleetNetwork,
  parseDeployment,
  postgresPasswordParameter,
  readDeployment,
  releaseParameterName,
  sandboxFunctionName,
  ssmParameterSource,
} from "../src/index.ts";

// Every id here is made up: no account's.
const staging: Deployment = {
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
    clients: { distributionId: "E3EXAMPLE2ABCD", connectionGroupId: "cg_2exampleabcd" },
  },
  secrets: { path: "/composable-staging/secret/" },
  image: { repository: "composable-staging/host" },
  logGroup: "/composable-staging/host",
};

const name = "composable-staging";

function problemsOf(value: unknown, options: { lowest?: number; region?: string } = {}): string[] {
  try {
    parseDeployment(typeof value === "string" ? value : JSON.stringify(value), {
      name,
      ...options,
    });
  } catch (error) {
    if (error instanceof DeploymentContractError) return [...error.problems];
    throw error;
  }
  return [];
}

function without(path: string): unknown {
  const copy = structuredClone(staging) as unknown as Record<string, unknown>;
  const keys = path.split(".");
  let at = copy;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  delete at[keys.at(-1) as string];
  return copy;
}

describe("the deployment contract", () => {
  it("reads a parameter that meets it", () => {
    expect(parseDeployment(JSON.stringify(staging), { name })).toEqual(staging);
    expect(
      parseDeployment(JSON.stringify(staging), { name, lowest: 2, region: "ap-southeast-2" }),
    ).toEqual(staging);
    const noClients = { ...staging, cloudfront: { ...staging.cloudfront, clients: null } };
    expect(parseDeployment(JSON.stringify(noClients), { name })).toEqual(noClients);
  });

  it("names every missing field", () => {
    expect(problemsOf(without("box.instanceId"))).toEqual(["box.instanceId is missing"]);
    expect(problemsOf(without("ports.doors"))).toEqual(["ports.doors is missing"]);
    expect(problemsOf(without("logGroup"))).toEqual(["logGroup is missing"]);
    expect(problemsOf({ contract: 2 })).toHaveLength(10);
    expect(problemsOf(without("sandbox.subnetIds"))).toEqual(["sandbox.subnetIds is missing"]);
  });

  it("reads contract 3's mail domain, required from 3 and absent on 2", () => {
    const three = { ...staging, contract: 3, mail: { domain: "staging.example.dev" } };
    expect(parseDeployment(JSON.stringify(three), { name, lowest: 3 }).mail).toEqual({
      domain: "staging.example.dev",
    });
    expect(parseDeployment(JSON.stringify({ ...three, mail: null }), { name }).mail).toBeNull();
    expect(problemsOf({ ...staging, contract: 3 })).toEqual([
      "mail is missing (contract 3: { domain } or null)",
    ]);
    expect(problemsOf({ ...three, mail: { domain: "Staging.Example.dev" } })).toEqual([
      "mail.domain must be a lowercase domain",
    ]);
    expect(parseDeployment(JSON.stringify(staging), { name }).mail).toBeUndefined();
    expect(problemsOf(staging, { lowest: 3 })[1]).toMatch(/contract 3: .*mail \{ domain \}/);
  });

  it("names a malformed field and what it must be", () => {
    expect(problemsOf({ ...staging, region: "Sydney" })).toEqual([
      "region must be an AWS region, such as ap-southeast-2",
    ]);
    expect(problemsOf({ ...staging, ports: { ...staging.ports, web: 70000 } })).toEqual([
      "ports.web must be a port number, 1 to 65535",
    ]);
    expect(
      problemsOf({
        ...staging,
        checks: {
          ...staging.checks,
          repository: "registry.dkr.ecr.ap-southeast-2.amazonaws.com/checks",
        },
      }),
    ).toEqual(["checks.repository must be an ECR repository name, without the registry"]);
  });

  it("refuses a field the contract does not have, up to the number it knows", () => {
    expect(problemsOf({ ...staging, extra: true })).toEqual(["extra is not part of the contract"]);
    expect(problemsOf({ ...staging, box: { ...staging.box, ssh: 22 } })).toEqual([
      "box.ssh is not part of the contract",
    ]);
  });

  it("reads a newer contract's parameter, ignoring what it adds", () => {
    const newer = {
      ...staging,
      contract: DEPLOYMENT_CONTRACT + 1,
      mail: null,
      added: { x: 1 },
    };
    const read = parseDeployment(JSON.stringify(newer), { name });
    expect(read.contract).toBe(DEPLOYMENT_CONTRACT + 1);
    expect("added" in read).toBe(false);
  });

  it("refuses a contract number lower than the release runs on, naming the change", () => {
    expect(problemsOf({ ...staging, contract: "1" })).toEqual(["contract must be a whole number"]);
    expect(problemsOf({ ...staging, box: "i-0123456789abcdef0" })).toEqual([
      "box must be an object",
    ]);
    // A release that needs a contract this code does not know: the cos is too old.
    expect(problemsOf(staging, { lowest: DEPLOYMENT_CONTRACT + 1 })[0]).toMatch(
      /this cos does not know .*use the cos of the release/,
    );
  });

  it("names each change between the parameter's number and the release's", async () => {
    // A contract 1 parameter (the module's first) is refused with contract 2's change, even for
    // a release that asks only for 1: this code reads contract 2 or later.
    const error = (() => {
      try {
        parseDeployment(JSON.stringify({ ...staging, contract: 1 }), { name, lowest: 1 });
      } catch (e) {
        return e as DeploymentContractError;
      }
      return null;
    })();
    expect(error?.problems[0]).toBe(
      "it meets contract 1; this release runs on contract 2 or later. Change the module:",
    );
    expect(error?.problems[1]).toMatch(/^contract 2: Contract 2 .*sandbox.functionPrefix/);
  });

  it("checks what the schema cannot say", () => {
    expect(problemsOf({ ...staging, secrets: { path: "/composable-live/secret/" } })).toEqual([
      "secrets.path must be under /composable-staging/ (got /composable-live/secret/)",
    ]);
    expect(
      problemsOf({ ...staging, sandbox: { ...staging.sandbox, functionPrefix: "other-sandbox" } }),
    ).toEqual([
      "sandbox.functionPrefix must start with the fleet's name composable-staging (got other-sandbox)",
    ]);
    // 34 characters: with the longest client id the function's name would be 65.
    const longPrefix = "composable-staging-sandbox-abcdefg";
    expect(
      problemsOf({ ...staging, sandbox: { ...staging.sandbox, functionPrefix: longPrefix } }),
    ).toEqual([
      "sandbox.functionPrefix must be 33 characters at most, so that <functionPrefix>-<client> is a Lambda function name for the longest client id (got 34)",
    ]);
    expect(
      problemsOf({
        ...staging,
        sandbox: { ...staging.sandbox, functionPrefix: longPrefix.slice(0, 33) },
      }),
    ).toEqual([]);
    // A checks function under the prefix would have the name of a client's sandbox function.
    expect(
      problemsOf({
        ...staging,
        checks: { ...staging.checks, functionName: "composable-staging-sandbox-checks" },
      }),
    ).toEqual([
      "checks.functionName must not start with composable-staging-sandbox-: that is where each client's sandbox function is named (got composable-staging-sandbox-checks)",
    ]);
    expect(CLIENT_ID_MAX).toBe(CLIENT_ID_LENGTH.max);
    expect(problemsOf({ ...staging, image: { repository: staging.checks.repository } })).toEqual([
      "image.repository and checks.repository must be two repositories",
    ]);
    expect(problemsOf({ ...staging, ports: { ...staging.ports, postgres: 8081 } })).toEqual([
      "ports.web and ports.postgres are both 8081: each needs a port of its own",
    ]);
    expect(
      problemsOf({ ...staging, buckets: { files: "same-bucket", backups: "same-bucket" } }),
    ).toEqual(["buckets.files and buckets.backups must be two buckets"]);
    expect(problemsOf(staging, { region: "us-east-1" })).toEqual([
      "region is ap-southeast-2, but cos read the parameter in us-east-1",
    ]);
  });

  it("refuses a value that is not a JSON object", () => {
    expect(problemsOf("not json")).toEqual(["its value is not JSON"]);
    expect(problemsOf("[1]")).toEqual(["its value is not a JSON object"]);
    expect(() => parseDeployment("{}", { name: "Composable Staging" })).toThrow(/not a fleet name/);
  });

  it("names the fleet's fixed places", () => {
    expect(deploymentParameterName(name)).toBe("/composable-staging/deployment");
    expect(releaseParameterName(name)).toBe("/composable-staging/release");
    expect(fleetDirectory(name)).toBe("/srv/cos/composable-staging/");
    expect(fleetCredentialsFile(name)).toBe("/srv/cos/composable-staging/aws/credentials.json");
    expect(postgresPasswordParameter(staging)).toBe("/composable-staging/secret/postgres");
    expect(fleetNetwork(name)).toBe("cos-composable-staging");
    expect(sandboxFunctionName(staging, "acme")).toBe("composable-staging-sandbox-acme");
  });

  it("is the committed JSON Schema (pnpm --filter @composable-os/release contract-schema)", () => {
    const committed = JSON.parse(
      readFileSync(new URL(`../${DEPLOYMENT_CONTRACT_SCHEMA_FILE}`, import.meta.url), "utf8"),
    );
    expect(committed).toEqual(deploymentContractJsonSchema());
    expect(committed.additionalProperties).toBe(false);
    expect(committed.required).toEqual(Object.keys(staging));
  });
});

describe("reading the parameter", () => {
  it("reads it from a source and refuses a missing one", async () => {
    const read = await readDeployment(
      async (parameter) =>
        parameter === "/composable-staging/deployment" ? JSON.stringify(staging) : null,
      { name },
    );
    expect(read).toEqual(staging);
    await expect(readDeployment(async () => null, { name: "composable-live" })).rejects.toThrow(
      /\/composable-live\/deployment does not meet the deployment contract:\n- it does not exist: apply the fleet's infrastructure/,
    );
  });

  it("calls SSM's GetParameter, signed", async () => {
    const calls: { url: string; target: string | null; auth: string | null; body: string }[] = [];
    const fake: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      const body = String(init?.body ?? "");
      calls.push({
        url: String(input),
        target: headers.get("x-amz-target"),
        auth: headers.get("authorization"),
        body,
      });
      const asked = JSON.parse(body).Name as string;
      if (asked === "/composable-staging/deployment") {
        return Response.json({
          Parameter: { Name: asked, Type: "String", Value: JSON.stringify(staging) },
        });
      }
      if (asked === "/composable-staging/broken") {
        return Response.json({ __type: "AccessDeniedException", message: "no" }, { status: 400 });
      }
      return Response.json({ __type: "ParameterNotFound" }, { status: 400 });
    };
    const source = ssmParameterSource({
      region: "ap-southeast-2",
      credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" }),
      fetch: fake,
      now: () => new Date("2026-12-15T00:00:00Z"),
    });
    expect(await readDeployment(source, { name, region: "ap-southeast-2" })).toEqual(staging);
    expect(calls[0]).toMatchObject({
      url: "https://ssm.ap-southeast-2.amazonaws.com/",
      target: "AmazonSSM.GetParameter",
      body: JSON.stringify({ Name: "/composable-staging/deployment" }),
    });
    expect(calls[0]?.auth).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261215\/ap-southeast-2\/ssm\/aws4_request/,
    );
    expect(await source("/composable-staging/nothing")).toBeNull();
    await expect(source("/composable-staging/broken")).rejects.toThrow(
      "SSM GetParameter /composable-staging/broken failed: 400 AccessDeniedException",
    );
  });
});
