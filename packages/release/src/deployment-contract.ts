// The deployment contract (stage 70 step 3, ADR 1310 decision 5): what a fleet's infrastructure
// gives `cos`, written by the private repository's OpenTofu module as the SSM parameter
// `/<name>/deployment` (a JSON string) and read here before every deploy. docs/deploying-to-aws.md
// is its document; `deployment-contract.schema.json` (in this package and in each release) is the
// same shape as a JSON Schema, so the module's tests can check their output without this
// repository holding a module.
//
// The contract has a number. A release's manifest names the lowest number it runs on, and the
// reader refuses a parameter whose number is lower, naming each change the module must make. A
// number only ever adds: a module that meets contract N meets every lower one. The one exception is
// contract 2, which changed fields of contract 1 before any fleet ran on it (the module and the
// engine were aligned, 2026-12-15): this code reads contract 2 or later only.
import { type AwsCredentialProvider, awsFetch } from "@composable-os/aws";
import { z } from "zod";

/** The newest contract this code knows. */
export const DEPLOYMENT_CONTRACT = 3;

/**
 * The lowest contract a release built by this code runs on: its manifest's `contract`. Contract
 * 3's `mail` is read when the parameter has it; on contract 2 `cos client add` gives a client no
 * sender on the fleet's mail domain, and says so.
 */
export const RELEASE_CONTRACT = 2;

/** The oldest contract this code reads (contract 2 changed contract 1's fields; see above). */
export const OLDEST_CONTRACT = 2;

/**
 * What each contract number asks of the module beyond the one before it, said as the change to
 * make. The reader names these when a parameter's number is too low.
 */
export const CONTRACT_CHANGES: Readonly<Record<number, string>> = Object.freeze({
  1: "Write /<name>/deployment with every field of contract 1 (docs/deploying-to-aws.md)",
  2: "Contract 2 (docs/deploying-to-aws.md, Contract changes): sandbox.functionName becomes sandbox.functionPrefix and gains subnetIds and roleArn; cloudfront becomes cloudfront.fleet { distributionId, domain } and cloudfront.clients { distributionId, connectionGroupId } or null; image becomes { repository }, the host image's ECR repository in the account (no token)",
  3: "Contract 3 (docs/deploying-to-aws.md, Contract changes): mail { domain }, the fleet's mail domain (its SES identity's, var.mail_domain), or null when the fleet sends no mail",
});

/** The schema file's name, in this package and among a release's files. */
export const DEPLOYMENT_CONTRACT_SCHEMA_FILE = "deployment-contract.schema.json";

/** A fleet's name prefix (`composable-staging`): what every name of the fleet starts with. */
export const FLEET_NAME = /^[a-z][a-z0-9-]{0,40}[a-z0-9]$/;

/** The parameter the module writes and `cos` reads. */
export function deploymentParameterName(name: string): string {
  return `/${name}/deployment`;
}

/** The parameter `cos` writes after a deploy: the release it put on the box. */
export function releaseParameterName(name: string): string {
  return `/${name}/release`;
}

/** Where `cos` writes the fleet's unit files and environment on the box (the module makes it, root's). */
export function fleetDirectory(name: string): string {
  return `/srv/cos/${name}/`;
}

/**
 * The file the module's credentials unit keeps the fleet's host-role credentials in (0400, root),
 * which `cos` mounts read-only into the fleet's containers.
 */
export function fleetCredentialsFile(name: string): string {
  return `/srv/cos/${name}/aws/credentials.json`;
}

/** The fleet's Docker network on the box (the module's), where its Postgres answers as `postgres`. */
export function fleetNetwork(name: string): string {
  return `cos-${name}`;
}

/** The longest name Lambda gives a function. */
const LAMBDA_FUNCTION_NAME_MAX = 64;
/**
 * The longest client id: `CLIENT_ID_LENGTH.max` of `@composable-os/db/registry`, written again
 * because the contract is read without the registry's modules. A test holds the two equal.
 */
export const CLIENT_ID_MAX = 30;

/** A client's sandbox function (stage 69 decision 13): `<prefix>-<client>`. */
export function sandboxFunctionName(
  deployment: Pick<Deployment, "sandbox">,
  client: string,
): string {
  return `${deployment.sandbox.functionPrefix}-${client}`;
}

/** The parameter holding the password of the fleet's Postgres administrative role. */
export function postgresPasswordParameter(deployment: Pick<Deployment, "secrets">): string {
  return `${deployment.secrets.path}postgres`;
}

const port = z
  .int()
  .min(1, { error: "must be a port number, 1 to 65535" })
  .max(65535, { error: "must be a port number, 1 to 65535" });

const text = (pattern: RegExp, error: string, description: string) =>
  z.string().regex(pattern, { error }).meta({ description });

function deploymentSchema(strict: boolean) {
  const object = strict ? z.strictObject : z.object;
  return object({
    contract: z
      .int()
      .min(1, { error: "must be a whole number, 1 or more" })
      .meta({ description: "The contract number this parameter meets." }),
    region: text(
      /^[a-z]{2}(-[a-z]+)+-\d$/,
      "must be an AWS region, such as ap-southeast-2",
      "The region the fleet is in (ap-southeast-2).",
    ),
    box: object({
      instanceId: text(
        /^i-[0-9a-f]{8,17}$/,
        "must be an EC2 instance id (i-…)",
        "The box's EC2 instance id, which SSM commands are sent to.",
      ),
      privateAddress: text(
        /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/,
        "must be an IPv4 address",
        "The box's private address, which the sandbox function's runs call the doors on.",
      ),
    }).meta({ description: "The one box the fleet's processes run on." }),
    ports: object({
      web: port.meta({ description: "The web process's port, the only one CloudFront reaches." }),
      doors: object({
        web: port.meta({ description: "The web process's sandbox door (stage 69)." }),
        worker: port.meta({ description: "The worker process's sandbox door (stage 69)." }),
      }).meta({
        description:
          "The doors the sandbox function's runs call back on, reachable only from the fleet's sandbox security group.",
      }),
      postgres: port.meta({
        description: "The fleet's Postgres server, reachable only from its containers' network.",
      }),
    }).meta({ description: "The fleet's ports on the box." }),
    buckets: object({
      files: text(
        /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
        "must be an S3 bucket name",
        "The fleet's files bucket.",
      ),
      backups: text(
        /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
        "must be an S3 bucket name",
        "The fleet's backup bucket: WAL, base backups and nightly dumps.",
      ),
    }),
    sandbox: object({
      functionPrefix: text(
        /^[A-Za-z0-9_-]{1,40}$/,
        "must be the start of a Lambda function name (40 characters at most)",
        "What each client's sandbox function is named under: <functionPrefix>-<client> (stage 69 decision 13).",
      ),
      securityGroupId: text(
        /^sg-[0-9a-f]{8,17}$/,
        "must be a security group id (sg-…)",
        "The security group every sandbox function's runs use.",
      ),
      subnetIds: z
        .array(
          text(/^subnet-[0-9a-f]{8,17}$/, "must be a subnet id (subnet-…)", "A sandbox subnet."),
        )
        .min(1, { error: "must name at least one subnet" })
        .meta({
          description:
            "The sandbox subnets every sandbox function runs in; sent with every change of a function's configuration.",
        }),
      roleArn: text(
        /^arn:aws:iam::\d{12}:role\/[A-Za-z0-9+=,.@_/-]+$/,
        "must be an IAM role ARN",
        "The role every sandbox function runs as.",
      ),
    }),
    checks: object({
      functionName: text(
        /^[A-Za-z0-9_-]{1,64}$/,
        "must be a Lambda function name",
        "The fleet's checks function (stage 69 step 8).",
      ),
      repository: text(
        /^(?!.*\.dkr\.ecr\.)[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)*$/,
        "must be an ECR repository name, without the registry",
        "The fleet's private ECR repository the checks image is copied into, by name: the registry is the account's in the region.",
      ),
    }),
    cloudfront: object({
      fleet: object({
        distributionId: text(
          /^E[A-Z0-9]{5,20}$/,
          "must be a CloudFront distribution id (E…)",
          "The fleet distribution: the fleet's domain and every hostname under it.",
        ),
        domain: text(
          /^[a-z0-9]+\.cloudfront\.net$/,
          "must be the distribution's domain (….cloudfront.net)",
          "The fleet distribution's own domain, which the deploy's smoke check goes through.",
        ),
      }),
      clients: object({
        distributionId: text(
          /^E[A-Z0-9]{5,20}$/,
          "must be a CloudFront distribution id (E…)",
          "The multi-tenant distribution client domains are tenants of.",
        ),
        connectionGroupId: text(
          /^[A-Za-z0-9_-]{1,128}$/,
          "must be a CloudFront connection group id",
          "The connection group a client domain's CNAME points at.",
        ),
      })
        .nullable()
        .meta({ description: "Client domains' distribution; null when the fleet has none." }),
    }),
    secrets: object({
      path: text(
        /^(\/[A-Za-z0-9_.-]+)+\/$/,
        "must be a parameter path ending in /",
        "The path the fleet's SecureString secrets live under (/<name>/secret/).",
      ),
    }),
    image: object({
      repository: text(
        /^(?!.*\.dkr\.ecr\.)[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)*$/,
        "must be an ECR repository name, without the registry",
        "The fleet's ECR repository the deploy copies the host image into, by digest, and the box pulls it from with its own role.",
      ),
    }),
    logGroup: text(
      /^[A-Za-z0-9_#./-]{1,512}$/,
      "must be a CloudWatch log group name",
      "The fleet's log group.",
    ),
    mail: object({
      domain: text(
        /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
        "must be a lowercase domain",
        "The fleet's mail domain: its SES identity's (Easy DKIM, MAIL FROM mail.<domain>); each client sends from <client>.<domain> (stage 71).",
      ),
    })
      .nullable()
      .optional()
      .meta({
        description:
          "Contract 3: the fleet's mail; null when it sends none. Required from contract 3, absent on contract 2.",
      }),
  }).meta({
    title: "Composable OS deployment contract",
    description:
      "The SSM parameter /<name>/deployment, written by a fleet's infrastructure and read by cos (docs/deploying-to-aws.md).",
  });
}

const strictSchema = deploymentSchema(true);
const looseSchema = deploymentSchema(false);

/** What `/<name>/deployment` holds. */
export type Deployment = z.infer<typeof strictSchema>;

/** The JSON Schema of the parameter, as published in each release. */
export function deploymentContractJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(strictSchema, { target: "draft-2020-12" }) as Record<string, unknown>;
}

/** The schema file's text, as a release carries it. */
export function deploymentContractSchemaText(): string {
  return `${JSON.stringify(deploymentContractJsonSchema(), null, 2)}\n`;
}

/** A parameter `cos` will not deploy to: every problem found, each naming what to change. */
export class DeploymentContractError extends Error {
  readonly parameter: string;
  readonly problems: readonly string[];
  constructor(parameter: string, problems: readonly string[]) {
    super(`${parameter} does not meet the deployment contract:\n- ${problems.join("\n- ")}`);
    this.name = "DeploymentContractError";
    this.parameter = parameter;
    this.problems = problems;
  }
}

export interface ReadDeploymentOptions {
  /** The fleet's name prefix (`composable-staging`). */
  name: string;
  /** The lowest contract the release runs on (its manifest's `contract`); never below OLDEST_CONTRACT. */
  lowest?: number;
  /** The region `cos` reads the parameter in; when given, the parameter must name the same. */
  region?: string;
}

const TYPE_NAMES: Readonly<Record<string, string>> = {
  int: "a whole number",
  number: "a whole number",
  string: "text",
  object: "an object",
};

function issuePath(path: readonly PropertyKey[]): string {
  return path.map(String).join(".");
}

/**
 * The parameter's value checked against the contract: JSON, the shape, a contract number no lower
 * than `lowest`, and what the schema cannot say (the names under the fleet's own path, the ports
 * apart, the two buckets apart). Throws a DeploymentContractError listing every problem.
 */
export function parseDeployment(value: string, options: ReadDeploymentOptions): Deployment {
  const parameter = deploymentParameterName(options.name);
  if (!FLEET_NAME.test(options.name)) {
    throw new Error(`${JSON.stringify(options.name)} is not a fleet name (composable-staging)`);
  }
  const lowest = Math.max(options.lowest ?? OLDEST_CONTRACT, OLDEST_CONTRACT);
  if (lowest > DEPLOYMENT_CONTRACT) {
    throw new DeploymentContractError(parameter, [
      `this release runs on contract ${lowest}, which this cos does not know (it knows up to ${DEPLOYMENT_CONTRACT}): use the cos of the release`,
    ]);
  }
  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    throw new DeploymentContractError(parameter, ["its value is not JSON"]);
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new DeploymentContractError(parameter, ["its value is not a JSON object"]);
  }
  const contract = (json as { contract?: unknown }).contract;
  if (typeof contract === "number" && Number.isInteger(contract) && contract < lowest) {
    const changes: string[] = [];
    for (let n = contract + 1; n <= lowest; n++) {
      changes.push(`contract ${n}: ${CONTRACT_CHANGES[n] ?? "see docs/deploying-to-aws.md"}`);
    }
    throw new DeploymentContractError(parameter, [
      `it meets contract ${contract}; this release runs on contract ${lowest} or later. Change the module:`,
      ...changes,
    ]);
  }
  // A parameter of a newer contract than this code knows may carry fields it does not: they are
  // ignored, since a number only adds. Up to the number it knows, an unknown field is a mistake.
  const schema =
    typeof contract === "number" && contract > DEPLOYMENT_CONTRACT ? looseSchema : strictSchema;
  const result = schema.safeParse(json, {
    error: (issue) => {
      if (issue.code !== "invalid_type") return undefined;
      if (issue.input === undefined) return "is missing";
      return `must be ${TYPE_NAMES[issue.expected] ?? issue.expected}`;
    },
  });
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      if (issue.code === "unrecognized_keys") {
        const where = issuePath(issue.path);
        return issue.keys
          .map((key) => `${where ? `${where}.` : ""}${key} is not part of the contract`)
          .join("; ");
      }
      return `${issuePath(issue.path) || "the value"} ${issue.message}`;
    });
    throw new DeploymentContractError(parameter, problems);
  }
  const deployment = result.data as Deployment;
  const problems: string[] = [];
  if (deployment.contract >= 3 && deployment.mail === undefined) {
    problems.push("mail is missing (contract 3: { domain } or null)");
  }
  const own = `/${options.name}/`;
  if (!deployment.secrets.path.startsWith(own)) {
    problems.push(`secrets.path must be under ${own} (got ${deployment.secrets.path})`);
  }
  if (!deployment.sandbox.functionPrefix.startsWith(options.name)) {
    problems.push(
      `sandbox.functionPrefix must start with the fleet's name ${options.name} (got ${deployment.sandbox.functionPrefix})`,
    );
  }
  // A Lambda function's name is 64 characters at most, and any client id may follow the prefix.
  const longestPrefix = LAMBDA_FUNCTION_NAME_MAX - 1 - CLIENT_ID_MAX;
  if (deployment.sandbox.functionPrefix.length > longestPrefix) {
    problems.push(
      `sandbox.functionPrefix must be ${longestPrefix} characters at most, so that <functionPrefix>-<client> is a Lambda function name for the longest client id (got ${deployment.sandbox.functionPrefix.length})`,
    );
  }
  // The host may invoke <functionPrefix>-*: a checks function under it would be a client's name.
  if (deployment.checks.functionName.startsWith(`${deployment.sandbox.functionPrefix}-`)) {
    problems.push(
      `checks.functionName must not start with ${deployment.sandbox.functionPrefix}-: that is where each client's sandbox function is named (got ${deployment.checks.functionName})`,
    );
  }
  if (deployment.image.repository === deployment.checks.repository) {
    problems.push("image.repository and checks.repository must be two repositories");
  }
  const ports = [
    ["ports.web", deployment.ports.web],
    ["ports.doors.web", deployment.ports.doors.web],
    ["ports.doors.worker", deployment.ports.doors.worker],
    ["ports.postgres", deployment.ports.postgres],
  ] as const;
  for (let i = 0; i < ports.length; i++) {
    for (let j = i + 1; j < ports.length; j++) {
      const [a, pa] = ports[i] as (typeof ports)[number];
      const [b, pb] = ports[j] as (typeof ports)[number];
      if (pa === pb) problems.push(`${a} and ${b} are both ${pa}: each needs a port of its own`);
    }
  }
  if (deployment.buckets.files === deployment.buckets.backups) {
    problems.push("buckets.files and buckets.backups must be two buckets");
  }
  if (options.region && deployment.region !== options.region) {
    problems.push(
      `region is ${deployment.region}, but cos read the parameter in ${options.region}`,
    );
  }
  if (problems.length) throw new DeploymentContractError(parameter, problems);
  return deployment;
}

/** Reads one parameter's value; null when it does not exist. */
export type ParameterSource = (name: string) => Promise<string | null>;

/**
 * Reads `/<name>/deployment` from `source` and checks it (parseDeployment). A missing parameter
 * is a DeploymentContractError saying the infrastructure has not been applied.
 */
export async function readDeployment(
  source: ParameterSource,
  options: ReadDeploymentOptions,
): Promise<Deployment> {
  const parameter = deploymentParameterName(options.name);
  const value = await source(parameter);
  if (value === null) {
    throw new DeploymentContractError(parameter, [
      "it does not exist: apply the fleet's infrastructure (the private repository's module) first, in this region and account",
    ]);
  }
  return parseDeployment(value, options);
}

export interface SsmParameterSourceOptions {
  region: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
  now?: () => Date;
}

/**
 * A ParameterSource over SSM's GetParameter, signed with `credentials`. The value is read as
 * stored (no decryption): the deployment parameter is a plain String.
 */
export function ssmParameterSource(options: SsmParameterSourceOptions): ParameterSource {
  return async (name) => {
    const response = await awsFetch(
      {
        service: "ssm",
        region: options.region,
        credentials: options.credentials,
        ...(options.fetch ? { fetch: options.fetch } : {}),
        ...(options.now ? { now: options.now } : {}),
      },
      {
        method: "POST",
        url: `https://ssm.${options.region}.amazonaws.com/`,
        headers: {
          "content-type": "application/x-amz-json-1.1",
          "x-amz-target": "AmazonSSM.GetParameter",
        },
        body: JSON.stringify({ Name: name }),
      },
    );
    const body = await response.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(body);
    } catch {
      // Not JSON: named below.
    }
    if (response.ok) {
      const value = (parsed as { Parameter?: { Value?: unknown } } | null)?.Parameter?.Value;
      if (typeof value !== "string")
        throw new Error(`SSM GetParameter ${name}: no value in the answer`);
      return value;
    }
    const type = String((parsed as { __type?: unknown } | null)?.__type ?? "");
    if (type.endsWith("ParameterNotFound")) return null;
    throw new Error(
      `SSM GetParameter ${name} failed: ${response.status} ${type || body.slice(0, 200)}`,
    );
  };
}
