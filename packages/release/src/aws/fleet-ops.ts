// What `cos` does to a fleet on AWS beyond a deploy (stage 70 step 5): the fleet as the client
// commands reach it, each client's own sandbox function made and deleted with the client (stage 69
// decision 13), `cos fleet rollback` and `cos fleet status`.
import {
  type Deployment,
  readDeployment,
  releaseParameterName,
  sandboxFunctionName,
} from "../deployment-contract.ts";
import { healthSmoke } from "../update.ts";
import {
  type BoxDisk,
  type FleetSettings,
  rollbackScript,
  sandboxVersionsScript,
  statusScript,
} from "./box.ts";
import {
  type AwsFleetContext,
  boxFailure,
  type Clients,
  clientsOf,
  FleetDeployError,
  type FleetReleaseRecord,
  onBox,
  readFleetRelease,
  readSettings,
  settingsParameterName,
} from "./engine.ts";
import { functionLogGroup, lambdaCodeSha256 } from "./lambda.ts";
import { LogsClient } from "./logs.ts";
import { BoxOperatorClient } from "./operator.ts";
import { newestUnder } from "./s3.ts";
import { FLEET_TAG } from "./ses.ts";

/** A fleet as its client commands reach it: installed, its release recorded. */
export interface OpenFleet {
  name: string;
  deployment: Deployment;
  record: FleetReleaseRecord;
  settings: FleetSettings;
  clients: Clients;
  operator: BoxOperatorClient;
}

/** Reads the fleet's parameter, release and settings; refuses a fleet not installed. */
export async function openFleet(context: AwsFleetContext, name: string): Promise<OpenFleet> {
  const clients = clientsOf(context);
  const deployment = await readDeployment((p) => clients.ssm.getParameter(p), {
    name,
    region: context.api.region,
  });
  const record = await readFleetRelease(clients.ssm, name);
  const settings = await readSettings(clients.ssm, name);
  if (!record || !settings) {
    throw new FleetDeployError("the fleet", [
      `${name} is not installed (${record ? settingsParameterName(name) : releaseParameterName(name)} is missing): cos fleet install first`,
    ]);
  }
  const operator = new BoxOperatorClient({
    ssm: clients.ssm,
    deployment,
    name,
    image: record.image,
    ...(context.pollMs !== undefined ? { pollMs: Math.min(context.pollMs, 400) } : {}),
  });
  return { name, deployment, record, settings, clients, operator };
}

async function writeRecord(fleet: OpenFleet, record: FleetReleaseRecord): Promise<void> {
  await fleet.clients.ssm.putParameter(releaseParameterName(fleet.name), JSON.stringify(record), {
    overwrite: true,
  });
  fleet.record = record;
}

/** The running release's environment given each client's sandbox version, worker and web restarted. */
async function applyVersions(fleet: OpenFleet, sandbox: Record<string, string>): Promise<void> {
  const { run } = await onBox(
    fleet.clients.ssm,
    fleet.deployment,
    "sandbox versions",
    sandboxVersionsScript({
      name: fleet.name,
      deployment: fleet.deployment,
      settings: fleet.settings,
      version: fleet.record.version,
      sandbox,
    }),
    300,
  );
  if (!run.ok) throw boxFailure("sandbox versions", run);
}

/**
 * A client's own sandbox function (stage 69 decision 13), made by `cos client add`: its log group
 * (30 days), the function from the running release's package in the fleet's sandbox subnets and
 * group as the fleet's sandbox role, a published version, and the running processes given it.
 * A re-run finds what is made. With no package (`zip` null: the release carries no sandbox) no
 * function is made, and that is said.
 */
export async function placeClientSandbox(
  context: AwsFleetContext,
  fleet: OpenFleet,
  client: string,
  zip: Uint8Array | null,
): Promise<string[]> {
  const fn = sandboxFunctionName(fleet.deployment, client);
  if (!zip) {
    return [
      `no sandbox function made for ${client}: the release ${fleet.record.version} carries no sandbox package, so its extension runs are refused until a release with one is deployed`,
    ];
  }
  const said: string[] = [];
  const vpc = {
    subnetIds: fleet.deployment.sandbox.subnetIds,
    securityGroupIds: [fleet.deployment.sandbox.securityGroupId],
  };
  const tags = { [FLEET_TAG]: fleet.name, "cos-client": client };
  const logGroup = functionLogGroup(fn);
  const logs = new LogsClient(context.api);
  if (await logs.ensureGroup(logGroup, tags)) said.push(`log group ${logGroup} made`);
  const sha = await lambdaCodeSha256(zip);
  const lambda = fleet.clients.lambda;
  let state = await lambda.getFunction(fn);
  if (!state) {
    state = await lambda.createFunction(fn, {
      zip,
      role: fleet.deployment.sandbox.roleArn,
      vpc,
      logGroup,
      tags,
      description: `The ${fleet.name} sandbox of ${client} (stage 69): its code's runs, no route out`,
    });
    said.push(`sandbox function ${fn} made`);
  } else if (state.codeSha256 !== sha) {
    await lambda.updateCode(fn, { zip });
    state = await lambda.waitUpdated(fn);
  }
  const version = await lambda.publishVersion(fn, sha);
  said.push(`sandbox function ${fn}: version ${version}`);
  if (fleet.record.sandbox[client] !== version) {
    const sandbox = { ...fleet.record.sandbox, [client]: version };
    await applyVersions(fleet, sandbox);
    await writeRecord(fleet, { ...fleet.record, sandbox });
    said.push("the fleet's worker and web restarted with it");
  }
  return said;
}

/** `cos client remove`'s last step: the client's function and log group deleted, its version dropped. */
export async function removeClientSandbox(
  context: AwsFleetContext,
  fleet: OpenFleet,
  client: string,
): Promise<string[]> {
  const fn = sandboxFunctionName(fleet.deployment, client);
  const said: string[] = [];
  if (fleet.record.sandbox[client] !== undefined) {
    const { [client]: _gone, ...sandbox } = fleet.record.sandbox;
    await applyVersions(fleet, sandbox);
    await writeRecord(fleet, { ...fleet.record, sandbox });
  }
  said.push(
    (await fleet.clients.lambda.deleteFunction(fn))
      ? `sandbox function ${fn} deleted`
      : `no sandbox function ${fn}`,
  );
  const logGroup = functionLogGroup(fn);
  said.push(
    (await new LogsClient(context.api).deleteGroup(logGroup))
      ? `log group ${logGroup} deleted`
      : `no log group ${logGroup}`,
  );
  return said;
}

/**
 * `cos fleet rollback`: the release before restarted on the box with its sandbox versions (its
 * units and environment, kept by the last deploy), and the health check through CloudFront. The
 * database is not rewound, so a record written since the upgrade stays; a rollback across a
 * breaking migration is refused. `/<name>/release` then names the release before as running and
 * the one rolled back from as previous.
 */
export async function rollbackFleet(
  context: AwsFleetContext,
  name: string,
): Promise<{ from: string; to: string; smoke: string }> {
  const fleet = await openFleet(context, name);
  const { record } = fleet;
  const previous = record.previous;
  if (!previous) {
    throw new FleetDeployError("rollback", [`${name} has no release before ${record.version}`]);
  }
  if (record.breaking?.length) {
    throw new FleetDeployError("rollback", [
      `${record.version} applied the breaking migration${record.breaking.length === 1 ? "" : "s"} ${record.breaking.join(", ")}: ${previous.version} may not run on that schema. Going back is a restore of the database (a person's decision), then cos fleet upgrade to the release wanted`,
    ]);
  }
  context.log(`Rolling ${name} back from ${record.version} to ${previous.version}`);
  const { run } = await onBox(
    fleet.clients.ssm,
    fleet.deployment,
    "rollback",
    rollbackScript(name, fleet.deployment, fleet.settings, previous),
    600,
  );
  if (!run.ok) throw boxFailure("rollback", run);
  const smoke = `https://${fleet.settings.callbackHostname}/api/health`;
  try {
    await healthSmoke(fleet.settings.callbackHostname, previous.version, {
      ...(context.smokeFetch ? { fetch: context.smokeFetch } : {}),
      ...(context.smokeOrigin ? { origin: context.smokeOrigin } : {}),
      attempts: 30,
      delayMs: context.pollMs ?? 3000,
      settle: 2,
    });
  } catch (error) {
    throw new FleetDeployError("smoke", [(error as Error).message]);
  }
  const at = (context.now?.() ?? new Date()).toISOString();
  await writeRecord(fleet, {
    ...previous,
    at,
    previous: {
      version: record.version,
      image: record.image,
      sandbox: record.sandbox,
      checksVersion: record.checksVersion,
      at: record.at,
    },
    history: [{ version: record.version, at: record.at }, ...record.history].slice(0, 20),
  });
  const missing = Object.keys(record.sandbox).filter((c) => previous.sandbox[c] === undefined);
  if (missing.length) {
    context.log(
      `  ${missing.join(", ")} had no sandbox function at ${previous.version}: their extension runs are refused until the next upgrade`,
    );
  }
  return { from: record.version, to: previous.version, smoke };
}

export interface FleetStatus {
  name: string;
  region: string;
  release: FleetReleaseRecord | null;
  settings: FleetSettings | null;
  box: {
    units: Record<string, string>;
    containers: Record<string, string>;
    previous: boolean;
    /** The box's root disk; absent when the box did not say (a release before issue #927's). */
    disk?: BoxDisk | null;
  };
  backups: { base: string | null; dump: string | null; error?: string };
  health: { ok: boolean; detail: string };
}

/**
 * `cos fleet status`: the parameter, `/<name>/release`, each process's unit and container on the
 * box and its root disk's free space, the last base backup and nightly dump in the backup bucket, and the health check through
 * CloudFront. Reads only.
 */
export async function fleetStatus(context: AwsFleetContext, name: string): Promise<FleetStatus> {
  const clients = clientsOf(context);
  const deployment = await readDeployment((p) => clients.ssm.getParameter(p), {
    name,
    region: context.api.region,
  });
  const release = await readFleetRelease(clients.ssm, name);
  const settings = await readSettings(clients.ssm, name);
  const { run, result } = await onBox<{
    units: Record<string, string>;
    containers: Record<string, string>;
    previous: boolean;
    disk?: BoxDisk | null;
  }>(clients.ssm, deployment, "status", statusScript(name), 60);
  if (!result) throw boxFailure("status", run);
  let backups: FleetStatus["backups"];
  try {
    backups = {
      base: await newestUnder(context.api, deployment.buckets.backups, "walg/basebackups_005/"),
      dump: await newestUnder(context.api, deployment.buckets.backups, "dumps/"),
    };
  } catch (error) {
    backups = { base: null, dump: null, error: (error as Error).message };
  }
  let health: FleetStatus["health"] = { ok: false, detail: "not installed" };
  if (settings && release) {
    try {
      await healthSmoke(settings.callbackHostname, release.version, {
        ...(context.smokeFetch ? { fetch: context.smokeFetch } : {}),
        ...(context.smokeOrigin ? { origin: context.smokeOrigin } : {}),
        attempts: 2,
        delayMs: context.pollMs ?? 1000,
      });
      health = {
        ok: true,
        detail: `https://${settings.callbackHostname}/api/health at ${release.version}`,
      };
    } catch (error) {
      health = { ok: false, detail: (error as Error).message };
    }
  }
  return { name, region: deployment.region, release, settings, box: result, backups, health };
}
