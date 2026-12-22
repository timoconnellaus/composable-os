// The AWS deploy engine (stage 70 step 4, ADR 1310): `cos fleet install` and `cos fleet upgrade`
// put a release on a fleet's box. The fleet's infrastructure is the private repository's module;
// what it gives is read from `/<name>/deployment` (the deployment contract). Every step on the box
// is a script sent through SSM Run Command (box.ts); the functions and the images are changed
// through their APIs, signed with the caller's credentials (the deployer role).
//
//   locate      /<name>/deployment, at the contract the release runs on
//   preflight   the release record (install: none; upgrade: an older version), the fleet's settings
//               and secrets by name, the box (Docker, its network, the credentials file), then the
//               operator's preflight over the database
//   image       the release's host image copied into the fleet's ECR repository, by digest, and
//               pulled on the box with the box's role
//   settings    the release's environment written on the box, its secrets read there
//   sandbox     every client's sandbox function given the release's package and a new version
//               (and the checks function the release's checks image)
//   migrate     the operator process: the fleet's database, the registry, each client's schema
//   restart     the units written; connections, worker and web restarted; the web process's health
//               answered locally with this version
//   smoke       the host's health through CloudFront, on the callback hostname
//   record      /<name>/release: what is on the box now, and what was before (step 5's rollback)
//   tidy        the fleet's host images the box no longer needs removed: every one but this
//               release's and the one before (issue #927). A failure here is said, never thrown
//
// Nothing here requires a payments setting: a fleet with no Stripe keys installs, upgrades and
// runs, and payments are simply not offered (the owner, 2026-12-15).
import type { AwsCredentialProvider } from "@composable-os/aws";
import type { ReleaseBundle } from "../bundle.ts";
import {
  type Deployment,
  readDeployment,
  releaseParameterName,
  sandboxFunctionName,
} from "../deployment-contract.ts";
import { deployableProblems, type ReleaseManifest } from "../manifest.ts";
import { compareVersions } from "../semver.ts";
import { healthSmoke } from "../update.ts";
import type { AwsApiOptions } from "./api.ts";
import {
  type BoxDisk,
  type BoxRelease,
  FLEET_SECRETS,
  type FleetSettings,
  operatorScript,
  POSTGRES_SECRET,
  preflightScript,
  pullScript,
  settingsScript,
  stopScript,
  tidyImagesScript,
  unitsScript,
} from "./box.ts";
import { LambdaClient, lambdaCodeSha256, sameVpc } from "./lambda.ts";
import { copyImage, ecrAccess, type RegistryAccess } from "./registry-copy.ts";
import { SesClient } from "./ses.ts";
import { type BoxRun, resultOf, SsmClient } from "./ssm.ts";

/** The parameter `cos fleet install` writes: what a fleet is beyond its infrastructure. */
export function settingsParameterName(name: string): string {
  return `/${name}/settings`;
}

/** How many past deploys `/<name>/release` keeps. */
const HISTORY = 20;

/** What `/<name>/release` holds. */
export interface FleetReleaseRecord {
  version: string;
  /** The image on the box, by digest, in the fleet's repository. */
  image: string;
  /** Each client's sandbox function's version, by client id. */
  sandbox: Record<string, string>;
  checksVersion: string | null;
  at: string;
  /**
   * The breaking migrations this deploy applied (BREAKING_MARK): a rollback across them is
   * refused, since the release before may not run on the schema they left. Absent: none.
   */
  breaking?: string[];
  /** The release before, as it was recorded (null on the first install). */
  previous: Omit<FleetReleaseRecord, "previous" | "history"> | null;
  /** The deploys before this one, newest first: version and when. */
  history: { version: string; at: string }[];
}

export interface AwsFleetContext {
  /** Region, credentials, and (tests) a fetch and endpoints. */
  api: AwsApiOptions;
  log: (line: string) => void;
  /** How the release's own registry is read (GHCR: a token with read access to its packages). */
  source?: (registry: string) => RegistryAccess;
  /** The fleet's registry (ECR in the account, from the credentials by default). */
  target?: () => Promise<RegistryAccess & { host: string }>;
  /** The fetch of the smoke check through CloudFront (tests: a fake edge). */
  smokeFetch?: typeof fetch;
  /** Where the smoke check goes instead of https://<callback hostname> (a fake edge in CI). */
  smokeOrigin?: string;
  /** The containers' log driver: "local" only for the install test on a box in CI. */
  boxLogs?: "awslogs" | "local";
  /** Between polls (SSM commands, Lambda updates, the smoke check). Tests pass 0. */
  pollMs?: number;
  now?: () => Date;
}

export interface FleetKeysAndSecrets {
  /** COS_ROOT_KEY and the rest of FLEET_SECRETS, by name. */
  secrets: Record<string, string>;
  /** The public half of COS_SECRETS_PRIVATE_KEY. */
  secretsPublicKey: string;
}

export interface FleetInstallInput {
  name: string;
  bundle: Pick<ReleaseBundle, "manifest" | "sandboxPackage">;
  settings: Omit<FleetSettings, "secretsPublicKey">;
  /** Makes the fleet's keys and secrets; called only when the fleet has none (never re-keyed). */
  newSecrets: () => Promise<FleetKeysAndSecrets>;
}

export interface FleetUpgradeInput {
  name: string;
  bundle: Pick<ReleaseBundle, "manifest" | "sandboxPackage">;
  /** Deploy the version on the box again (a repair), rather than refusing it. */
  again?: boolean;
}

export interface FleetDeployResult {
  name: string;
  version: string;
  previous: string | null;
  image: string;
  sandbox: Record<string, string>;
  /** Clients with no sandbox function yet (`cos client` makes it, stage 70 step 5). */
  sandboxMissing: string[];
  checksVersion: string | null;
  /** Clients whose migration failed: their schema was left as it was. */
  failedClients: string[];
  /** The breaking migrations it applied, for which the processes were stopped first. */
  breaking: string[];
  /** What stops the fleet's mail (SES's sandbox, the mail domain unverified); empty when nothing. */
  mail: string[];
  smoke: string;
  /** The old host images this deploy removed from the box, by reference. */
  imagesRemoved: string[];
}

/** A deploy refused before anything changed, or stopped at a step: every problem named. */
export class FleetDeployError extends Error {
  readonly step: string;
  readonly problems: readonly string[];
  constructor(step: string, problems: readonly string[]) {
    super(`cos fleet: ${step}:\n- ${problems.join("\n- ")}`);
    this.name = "FleetDeployError";
    this.step = step;
    this.problems = problems;
  }
}

export interface Clients {
  ssm: SsmClient;
  lambda: LambdaClient;
}

export function clientsOf(context: AwsFleetContext): Clients {
  const options = {
    ...context.api,
    ...(context.pollMs === undefined ? {} : { pollMs: context.pollMs }),
  };
  return { ssm: new SsmClient(options), lambda: new LambdaClient(options) };
}

/** `/<name>/release`, or null before the first install. */
export async function readFleetRelease(
  ssm: SsmClient,
  name: string,
): Promise<FleetReleaseRecord | null> {
  const value = await ssm.getParameter(releaseParameterName(name));
  if (value === null) return null;
  try {
    return JSON.parse(value) as FleetReleaseRecord;
  } catch {
    throw new FleetDeployError("locate", [`${releaseParameterName(name)} is not JSON`]);
  }
}

export async function readSettings(ssm: SsmClient, name: string): Promise<FleetSettings | null> {
  const value = await ssm.getParameter(settingsParameterName(name));
  if (value === null) return null;
  const parsed = JSON.parse(value) as FleetSettings;
  return parsed;
}

function settingsProblems(settings: Omit<FleetSettings, "secretsPublicKey">): string[] {
  const problems: string[] = [];
  const host = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (settings.environment !== "live" && settings.environment !== "staging") {
    problems.push("the environment must be live or staging");
  }
  if (!host.test(settings.domain)) problems.push(`${settings.domain} is not a domain`);
  if (!host.test(settings.callbackHostname)) {
    problems.push(`${settings.callbackHostname} is not a hostname`);
  } else if (!settings.callbackHostname.endsWith(`.${settings.domain}`)) {
    problems.push(
      `the callback hostname ${settings.callbackHostname} must be under the fleet's domain ${settings.domain} (the fleet distribution serves *.${settings.domain})`,
    );
  }
  return problems;
}

/** Runs one box script, refusing a failure with what the box said. */
export async function onBox<T>(
  ssm: SsmClient,
  deployment: Deployment,
  step: string,
  script: string,
  timeoutSeconds = 900,
): Promise<{ run: BoxRun; result: T | null }> {
  const run = await ssm.run(deployment.box.instanceId, script, {
    comment: `cos fleet: ${step}`,
    timeoutSeconds,
  });
  const result = resultOf<T>(run);
  return { run, result };
}

export function boxFailure(step: string, run: BoxRun, detail: string[] = []): FleetDeployError {
  const said = [run.stdout, run.stderr]
    .join("\n")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("COS-RESULT "))
    .slice(-15);
  return new FleetDeployError(step, [
    ...detail,
    `the box's command ended ${run.status} (exit ${run.code})`,
    ...said.map((l) => `box: ${l}`),
  ]);
}

/** The release's image as the fleet's registry holds it: copied there first when it is not. */
async function placeImage(
  context: AwsFleetContext,
  deployment: Deployment,
  manifest: ReleaseManifest,
  version: string,
): Promise<string> {
  const image = manifest.image;
  if (!image) throw new FleetDeployError("image", ["the release has no host image"]);
  const target = await (context.target ?? (() => ecrAccess(context.api)))();
  const reference = `${target.host}/${deployment.image.repository}@${image.digest}`;
  if (image.registry === target.host && image.repository === deployment.image.repository) {
    return reference;
  }
  const source = context.source?.(image.registry) ?? { origin: `https://${image.registry}` };
  context.log(`  copying the host image to ${deployment.image.repository}`);
  await copyImage({
    from: { access: source, repository: image.repository },
    to: { access: target, repository: deployment.image.repository },
    digest: image.digest,
    tag: version,
    ...(context.api.fetch ? { fetch: context.api.fetch } : {}),
    log: context.log,
  });
  return reference;
}

/** The checks image into the fleet's repository and the checks function onto it, published. */
async function placeChecks(
  context: AwsFleetContext,
  clients: Clients,
  deployment: Deployment,
  manifest: ReleaseManifest,
): Promise<string | null> {
  const checks = manifest.checks;
  if (!checks) return null;
  const target = await (context.target ?? (() => ecrAccess(context.api)))();
  const [registry, ...rest] = checks.repository.split("/");
  const sourceRepository = rest.join("/");
  if (!(registry === target.host && sourceRepository === deployment.checks.repository)) {
    const source = context.source?.(registry as string) ?? { origin: `https://${registry}` };
    context.log(`  copying the checks image to ${deployment.checks.repository}`);
    await copyImage({
      from: { access: source, repository: sourceRepository },
      to: { access: target, repository: deployment.checks.repository },
      digest: checks.digest,
      tag: `release-${manifest.version}`,
      ...(context.api.fetch ? { fetch: context.api.fetch } : {}),
      log: context.log,
    });
  }
  const fn = deployment.checks.functionName;
  if (!(await clients.lambda.getFunction(fn))) {
    throw new FleetDeployError("sandbox", [
      `the checks function ${fn} does not exist (the module makes it)`,
    ]);
  }
  await clients.lambda.updateCode(fn, {
    imageUri: `${target.host}/${deployment.checks.repository}@${checks.digest}`,
  });
  const state = await clients.lambda.waitUpdated(fn);
  return clients.lambda.publishVersion(fn, state.codeSha256);
}

/**
 * Every client's sandbox function given the release's package, each published as a version the
 * release is started with. A client with no function yet is named, not made (step 5 makes it).
 * A function whose network has drifted from the contract's is put back, the network always sent.
 */
async function placeSandbox(
  context: AwsFleetContext,
  clients: Clients,
  deployment: Deployment,
  bundle: FleetInstallInput["bundle"],
  clientIds: string[],
): Promise<{ versions: Record<string, string>; missing: string[] }> {
  const versions: Record<string, string> = {};
  const missing: string[] = [];
  if (!bundle.manifest.sandbox) return { versions, missing };
  if (!bundle.sandboxPackage) {
    throw new FleetDeployError("sandbox", [
      "the release names a sandbox package it does not carry",
    ]);
  }
  const zip = bundle.sandboxPackage;
  const sha = await lambdaCodeSha256(zip);
  const vpc = {
    subnetIds: deployment.sandbox.subnetIds,
    securityGroupIds: [deployment.sandbox.securityGroupId],
  };
  for (const client of clientIds) {
    const fn = sandboxFunctionName(deployment, client);
    const state = await clients.lambda.getFunction(fn);
    if (!state) {
      missing.push(client);
      continue;
    }
    if (!sameVpc(state.vpc, vpc)) {
      context.log(`  ${fn}: its network put back to the fleet's sandbox subnets`);
      await clients.lambda.updateConfiguration(fn, { vpc });
      await clients.lambda.waitUpdated(fn);
    }
    if (state.codeSha256 !== sha) {
      await clients.lambda.updateCode(fn, { zip });
      await clients.lambda.waitUpdated(fn);
    }
    versions[client] = await clients.lambda.publishVersion(fn, sha);
    context.log(`  ${fn}: version ${versions[client]}`);
  }
  return { versions, missing };
}

interface Located {
  deployment: Deployment;
  record: FleetReleaseRecord | null;
}

async function locate(
  context: AwsFleetContext,
  clients: Clients,
  name: string,
  manifest: ReleaseManifest,
): Promise<Located> {
  const problems = deployableProblems(manifest);
  if (!manifest.image) problems.push("the release has no host image (cos release build --image)");
  if (problems.length) throw new FleetDeployError("the release", problems);
  context.log(`Locating ${name} in ${context.api.region}`);
  const deployment = await readDeployment((p) => clients.ssm.getParameter(p), {
    name,
    lowest: manifest.contract ?? 1,
    region: context.api.region,
  });
  const record = await readFleetRelease(clients.ssm, name);
  return { deployment, record };
}

/** Which of the fleet's secrets are missing, by name (values are never read here). */
async function missingSecrets(
  clients: Clients,
  deployment: Deployment,
): Promise<{ present: Set<string>; missing: string[] }> {
  const names = await clients.ssm.parameterNames(deployment.secrets.path);
  const present = new Set(names.map((n) => n.slice(deployment.secrets.path.length)));
  return { present, missing: [...FLEET_SECRETS].filter((s) => !present.has(s)) };
}

async function boxPreflight(
  context: AwsFleetContext,
  clients: Clients,
  name: string,
  deployment: Deployment,
): Promise<void> {
  context.log("Checking the box");
  const { run, result } = await onBox<{ ok: boolean; problems: string[] }>(
    clients.ssm,
    deployment,
    "preflight",
    preflightScript(name),
    120,
  );
  if (!result) throw boxFailure("preflight", run);
  if (!result.ok) throw new FleetDeployError("preflight", result.problems);
}

interface ClientPreflight {
  client: string;
  schema: boolean;
  unknownMigrations: string[];
  pending: string[];
  /** Its pending migrations that are breaking (an operator before step 5 says nothing). */
  breaking?: string[];
  incompatible: { id: string; contractVersion: number; status: string }[];
}

async function deploy(
  context: AwsFleetContext,
  clients: Clients,
  located: Located,
  input: {
    name: string;
    bundle: FleetInstallInput["bundle"];
    settings: FleetSettings;
    install: boolean;
  },
): Promise<FleetDeployResult> {
  const { deployment, record } = located;
  const { name, bundle, settings } = input;
  const manifest = bundle.manifest;
  const version = manifest.version;

  context.log("Putting the host image on the box");
  const image = await placeImage(context, deployment, manifest, version);
  const release: BoxRelease = {
    name,
    deployment,
    settings,
    version,
    image,
    sandbox: {},
    checksVersion: null,
    ...(context.boxLogs ? { logs: context.boxLogs } : {}),
  };
  const pulled = await onBox(clients.ssm, deployment, "pull", pullScript(name, deployment, image));
  if (!pulled.run.ok) throw boxFailure("pull", pulled.run);

  // The settings once now, for the operator's preflight; again below with the sandbox's versions.
  const written = await writeSettings(clients, release);
  if (!written.ok) throw written.error;

  const prepared = await operator(clients, release, "prepare");
  if (!prepared.ok) throw prepared.error;
  const supported = manifest.extensionContract.supported.join(",");
  const checked = await operator<{ clients: ClientPreflight[] }>(clients, release, "preflight", [
    "--supported",
    supported,
  ]);
  if (!checked.ok) throw checked.error;
  const refused: string[] = [];
  for (const c of checked.result.clients) {
    if (c.unknownMigrations.length) {
      refused.push(
        `${c.client}'s schema has migrations this release does not know (${c.unknownMigrations.join(", ")}): its database is newer than ${version}`,
      );
    }
    for (const e of c.incompatible) {
      refused.push(
        `${c.client}'s extension ${e.id} (${e.status}) speaks contract ${e.contractVersion}; ${version} runs ${supported}`,
      );
    }
  }
  if (refused.length) throw new FleetDeployError("preflight", refused);
  const clientIds = checked.result.clients.map((c) => c.client);
  context.log(`  ${clientIds.length} client${clientIds.length === 1 ? "" : "s"} on the fleet`);
  // A breaking migration is applied with nothing of the old release running on it, and a rollback
  // will not cross it: said now, before anything of the fleet's processes changes.
  const breaking = [...new Set(checked.result.clients.flatMap((c) => c.breaking ?? []))].sort();
  if (breaking.length) {
    context.log(
      `  breaking migration${breaking.length === 1 ? "" : "s"} ${breaking.join(", ")}: the fleet's processes stop before the migration and start again on ${version} (a few minutes down); cos fleet rollback will not return past ${version}`,
    );
  }

  context.log("Publishing the sandbox");
  const sandbox = await placeSandbox(context, clients, deployment, bundle, clientIds);
  for (const client of sandbox.missing) {
    context.log(
      `  ${client} has no sandbox function ${sandboxFunctionName(deployment, client)} yet: its runs wait for it`,
    );
  }
  const checksVersion = await placeChecks(context, clients, deployment, manifest);
  release.sandbox = sandbox.versions;
  release.checksVersion = checksVersion;
  const rewritten = await writeSettings(clients, release);
  if (!rewritten.ok) throw rewritten.error;

  if (breaking.length) {
    context.log("Stopping the fleet's processes for the breaking migration");
    const stopped = await onBox(clients.ssm, deployment, "stop", stopScript(name), 120);
    if (!stopped.run.ok) throw boxFailure("stop", stopped.run);
  }
  context.log("Migrating the database");
  const migrated = await operator<{ clients: { client: string; failed: unknown }[] }>(
    clients,
    release,
    "migrate",
  );
  // A client's failure leaves its schema as it was and the others go on: the deploy goes on and
  // names it. Any other failure (the database, the registry) stops here, the old release running.
  if (!migrated.ok && !migrated.result) throw migrated.error;
  const failedClients = (migrated.result?.clients ?? [])
    .filter((c) => c.failed)
    .map((c) => c.client);

  context.log("Restarting connections, worker and web");
  const restarted = await onBox<{ ok: boolean; health: unknown; active: Record<string, string> }>(
    clients.ssm,
    deployment,
    "restart",
    unitsScript(release),
    600,
  );
  if (!restarted.result?.ok) {
    const active = restarted.result?.active ?? {};
    throw boxFailure("restart", restarted.run, [
      `the web process did not answer its health at ${version} on the box`,
      ...Object.entries(active).map(([u, s]) => `${u}: ${s}`),
    ]);
  }

  const smokeUrl = `https://${settings.callbackHostname}/api/health`;
  context.log(`Checking ${smokeUrl} through CloudFront`);
  try {
    await healthSmoke(settings.callbackHostname, version, {
      ...(context.smokeFetch ? { fetch: context.smokeFetch } : {}),
      ...(context.smokeOrigin ? { origin: context.smokeOrigin } : {}),
      attempts: 30,
      delayMs: context.pollMs ?? 3000,
      settle: 2,
    });
  } catch (error) {
    throw new FleetDeployError("smoke", [
      (error as Error).message,
      `the box answers at ${version}; CloudFront (${deployment.cloudfront.fleet.domain}) did not: check the fleet distribution's alias for ${settings.callbackHostname} and its DNS`,
    ]);
  }

  const at = (context.now?.() ?? new Date()).toISOString();
  const next: FleetReleaseRecord = {
    version,
    image,
    sandbox: sandbox.versions,
    checksVersion,
    at,
    ...(breaking.length ? { breaking } : {}),
    previous: record
      ? {
          version: record.version,
          image: record.image,
          sandbox: record.sandbox,
          checksVersion: record.checksVersion,
          at: record.at,
        }
      : null,
    history: [
      ...(record ? [{ version: record.version, at: record.at }] : []),
      ...(record?.history ?? []),
    ].slice(0, HISTORY),
  };
  await clients.ssm.putParameter(releaseParameterName(name), JSON.stringify(next), {
    overwrite: true,
  });
  context.log(`${name} runs ${version}`);
  const imagesRemoved = await tidyImages(context, clients, deployment, [
    image,
    ...(record && record.image !== image ? [record.image] : []),
  ]);
  const mail = await mailChecks(context, deployment);
  for (const line of mail) context.log(`  mail: ${line}`);
  return {
    name,
    version,
    previous: record?.version ?? null,
    image,
    sandbox: sandbox.versions,
    sandboxMissing: sandbox.missing,
    checksVersion,
    failedClients,
    breaking,
    smoke: smokeUrl,
    mail,
    imagesRemoved,
  };
}

/** Bytes as a person reads them: `1.2 GB`, `340 MB`. */
export function bytesText(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

/**
 * The last step of a deploy (issue #927): the fleet's host images the box no longer needs removed,
 * keeping `keep` (the release now running and the one before, which `cos fleet rollback` restarts).
 * It runs only once the release is recorded, so a deploy that stopped earlier leaves the box's
 * images as they were. The release is already running: a failure here is said and never thrown.
 */
async function tidyImages(
  context: AwsFleetContext,
  clients: Clients,
  deployment: Deployment,
  keep: string[],
): Promise<string[]> {
  context.log("Clearing old host images from the box");
  try {
    const { run, result } = await onBox<{
      removed: string[];
      kept: string[];
      disk: BoxDisk | null;
    }>(clients.ssm, deployment, "tidy", tidyImagesScript(keep), 300);
    if (!result || !run.ok) {
      context.log(
        `  the old images were not cleared (the box's command ended ${run.status}, exit ${run.code}): the release runs, and the next upgrade tries again`,
      );
      return [];
    }
    const removed = result.removed ?? [];
    const free = result.disk ? `; ${bytesText(result.disk.freeBytes)} free on the root disk` : "";
    context.log(`  ${removed.length} removed, ${(result.kept ?? []).length} kept${free}`);
    return removed;
  } catch (error) {
    context.log(
      `  the old images were not cleared (${(error as Error).message}): the release runs, and the next upgrade tries again`,
    );
    return [];
  }
}

/**
 * What stops the fleet's mail (stage 71 step 5, criterion 13), said after a deploy and never
 * refusing it: SES's account still in its sandbox (production access is asked of AWS by a person,
 * once per account and region), and the fleet's mail domain's identity not verified (its DKIM
 * records not seen). Nothing when all is well; one line saying why when it could not be read.
 */
export async function mailChecks(
  context: AwsFleetContext,
  deployment: Deployment,
): Promise<string[]> {
  const domain = deployment.mail?.domain;
  if (!domain) return [];
  const ses = new SesClient(context.api);
  const said: string[] = [];
  try {
    const account = await ses.account();
    if (!account.production) {
      said.push(
        `SES's account is in its sandbox in ${deployment.region}: mail goes only to verified addresses. Ask AWS for production access (SES console, Account dashboard), once for the account`,
      );
    }
    if (!account.sending)
      said.push(`SES has sending paused for the account in ${deployment.region}`);
    const identity = await ses.getIdentity(domain);
    if (!identity) {
      said.push(`SES has no identity for the fleet's mail domain ${domain}: the module makes it`);
    } else if (!identity.verified) {
      said.push(
        `${domain} is not verified in SES (DKIM ${identity.dkim}): its DKIM records are the module's, in the domain's DNS`,
      );
    }
  } catch (error) {
    said.push(`SES could not be read: ${(error as Error).message}`);
  }
  return said;
}

async function writeSettings(
  clients: Clients,
  release: BoxRelease,
): Promise<{ ok: true } | { ok: false; error: FleetDeployError }> {
  const { run, result } = await onBox<{ ok: boolean; missing?: string[]; multiline?: string[] }>(
    clients.ssm,
    release.deployment,
    "settings",
    settingsScript(release),
    120,
  );
  if (result?.ok) return { ok: true };
  if (result) {
    return {
      ok: false,
      error: new FleetDeployError("settings", [
        ...(result.missing ?? []).map(
          (s) => `the secret ${release.deployment.secrets.path}${s} is missing`,
        ),
        ...(result.multiline ?? []).map((s) => `the secret ${s} holds more than one line`),
      ]),
    };
  }
  return { ok: false, error: boxFailure("settings", run) };
}

async function operator<T>(
  clients: Clients,
  release: BoxRelease,
  command: string,
  args: string[] = [],
): Promise<{ ok: true; result: T } | { ok: false; result: T | null; error: FleetDeployError }> {
  const { run, result } = await onBox<{ ok: boolean; result?: T; error?: string }>(
    clients.ssm,
    release.deployment,
    `operator ${command}`,
    operatorScript(release, command, args),
    1800,
  );
  if (result?.ok && run.ok) return { ok: true, result: result.result as T };
  return {
    ok: false,
    result: (result?.result as T | undefined) ?? null,
    error: boxFailure(`operator ${command}`, run, result?.error ? [result.error] : []),
  };
}

/**
 * `cos fleet install`: a release on a fleet's box for the first time. Makes the fleet's keys and
 * secrets when it has none (never replaces one), writes `/<name>/settings`, then deploys.
 */
export async function installFleet(
  context: AwsFleetContext,
  input: FleetInstallInput,
): Promise<FleetDeployResult> {
  const clients = clientsOf(context);
  const problems = settingsProblems(input.settings);
  if (problems.length) throw new FleetDeployError("the fleet's settings", problems);
  const located = await locate(context, clients, input.name, input.bundle.manifest);
  if (located.record) {
    throw new FleetDeployError("preflight", [
      `${input.name} runs ${located.record.version} already: use cos fleet upgrade`,
    ]);
  }
  const existing = await readSettings(clients.ssm, input.name);
  if (existing && existing.environment !== input.settings.environment) {
    throw new FleetDeployError("preflight", [
      `${settingsParameterName(input.name)} says ${existing.environment}, not ${input.settings.environment}`,
    ]);
  }
  const { present, missing } = await missingSecrets(clients, located.deployment);
  if (!present.has(POSTGRES_SECRET)) {
    throw new FleetDeployError("preflight", [
      `${located.deployment.secrets.path}${POSTGRES_SECRET} is missing: the module's Postgres unit makes it on the box's first start`,
    ]);
  }
  await boxPreflight(context, clients, input.name, located.deployment);

  let secretsPublicKey = existing?.secretsPublicKey ?? null;
  if (missing.length) {
    if (!missing.includes("COS_SECRETS_PRIVATE_KEY") && !secretsPublicKey) {
      throw new FleetDeployError("preflight", [
        `the fleet has COS_SECRETS_PRIVATE_KEY but no ${settingsParameterName(input.name)} naming its public key: restore the parameter (it is not made again, or every sealed secret is lost)`,
      ]);
    }
    context.log(`Making the fleet's secrets: ${missing.join(", ")}`);
    const made = await input.newSecrets();
    for (const secret of missing) {
      const value = made.secrets[secret];
      if (!value) throw new FleetDeployError("secrets", [`no value was made for ${secret}`]);
      await clients.ssm.putParameter(`${located.deployment.secrets.path}${secret}`, value, {
        secure: true,
        overwrite: false,
      });
    }
    if (missing.includes("COS_SECRETS_PRIVATE_KEY")) secretsPublicKey = made.secretsPublicKey;
  }
  if (!secretsPublicKey) {
    throw new FleetDeployError("preflight", ["the fleet's secrets public key is unknown"]);
  }
  const settings: FleetSettings = { ...input.settings, secretsPublicKey };
  await clients.ssm.putParameter(settingsParameterName(input.name), JSON.stringify(settings), {
    overwrite: true,
  });
  return deploy(context, clients, located, {
    name: input.name,
    bundle: input.bundle,
    settings,
    install: true,
  });
}

/** `cos fleet upgrade`: a newer release on a fleet already installed. */
export async function upgradeFleet(
  context: AwsFleetContext,
  input: FleetUpgradeInput,
): Promise<FleetDeployResult> {
  const clients = clientsOf(context);
  const located = await locate(context, clients, input.name, input.bundle.manifest);
  const version = input.bundle.manifest.version;
  if (!located.record) {
    throw new FleetDeployError("preflight", [
      `${input.name} has no release recorded (${releaseParameterName(input.name)}): use cos fleet install`,
    ]);
  }
  const order = compareVersions(version, located.record.version);
  if (order < 0) {
    throw new FleetDeployError("preflight", [
      `${input.name} runs ${located.record.version}, newer than ${version}: a fleet is not moved back by an upgrade (stage 70 step 5's rollback)`,
    ]);
  }
  if (order === 0 && !input.again) {
    throw new FleetDeployError("preflight", [
      `${input.name} runs ${version} already (--again deploys it again)`,
    ]);
  }
  const settings = await readSettings(clients.ssm, input.name);
  if (!settings) {
    throw new FleetDeployError("preflight", [
      `${settingsParameterName(input.name)} is missing (cos fleet install writes it)`,
    ]);
  }
  const { present, missing } = await missingSecrets(clients, located.deployment);
  if (!present.has(POSTGRES_SECRET)) missing.push(POSTGRES_SECRET);
  if (missing.length) {
    throw new FleetDeployError(
      "preflight",
      missing.map((s) => `the secret ${located.deployment.secrets.path}${s} is missing`),
    );
  }
  await boxPreflight(context, clients, input.name, located.deployment);
  return deploy(context, clients, located, {
    name: input.name,
    bundle: input.bundle,
    settings,
    install: false,
  });
}

/** The AWS options from a region and credentials, with the endpoint override `COS_AWS_ENDPOINT`. */
export function awsApiOptions(input: {
  region: string;
  credentials: AwsCredentialProvider;
  endpoint?: string;
  fetch?: typeof fetch;
}): AwsApiOptions {
  return {
    region: input.region,
    credentials: input.credentials,
    ...(input.fetch ? { fetch: input.fetch } : {}),
    ...(input.endpoint ? { endpoint: () => input.endpoint as string } : {}),
  };
}
