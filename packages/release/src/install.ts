// A non-interactive install of a release bundle from a complete deployment state: the same steps
// `create-composable-os` runs (ADR 0165), for callers that have already made every choice.
//
//   Hyperdrive → provision resources → AI Gateway → the database made ready (its schema from the
//   baseline, or a fleet's registry) → core migrations → record the state → deploy every Worker
//
// Each step finds what exists before creating anything, so a re-run after a failure converges.
import type { ReleaseBundle } from "./bundle.ts";
import type { CloudflareClient, HyperdriveOrigin } from "./cloudflare.ts";
import type { DeploymentDatabase } from "./database.ts";
import {
  assertSameProduct,
  type DeploymentState,
  type DeployResult,
  deployWorkers,
  type Log,
} from "./deploy.ts";
import type { FleetDeployInput } from "./fleet.ts";
import { mergeSecrets, provisionAiGateway, suppliedGatewayToken } from "./gateway.ts";
import {
  hasPostgresFiles,
  hyperdriveName,
  placementFor,
  provisionHyperdrive,
  SINGLE_CLIENT_SCHEMA,
} from "./postgres.ts";
import { provisionDeployment } from "./provision.ts";

export interface InstallReleaseInput {
  api: CloudflareClient;
  bundle: ReleaseBundle;
  /** Every choice made; `resources` may be empty (they are found or created by name). */
  state: DeploymentState;
  /** Secret values to set, per manifest Worker name. */
  secrets: Record<string, Record<string, string>>;
  /** A fleet deployment's keys and signed props (stage 66 step 7), when `state.fleet` is set. */
  fleet?: FleetDeployInput;
  /**
   * The origin parsed from the connection string (sent to Hyperdrive, never kept) and the database
   * the engine prepares and migrates before any Worker takes traffic (stage 67 step 12).
   */
  postgres: { origin: HyperdriveOrigin; database: DeploymentDatabase };
  log?: Log;
}

export interface InstallReleaseResult {
  state: DeploymentState;
  /** Where the deployment's records are, to write its state again. */
  database: DeploymentDatabase;
  migrations: string[];
  deploy: DeployResult;
  warnings: string[];
}

export async function installRelease(input: InstallReleaseInput): Promise<InstallReleaseResult> {
  const { api, bundle } = input;
  const log = input.log ?? (() => {});
  const manifest = bundle.manifest;
  assertSameProduct(input.state, manifest.product);
  // First the Hyperdrive configuration (made or adopted by name, pointed at the origin): every
  // later step's state names it.
  if (!hasPostgresFiles(manifest)) {
    throw new Error(
      `${manifest.productLabel} ${manifest.version} carries no Postgres baseline: it cannot be installed on Postgres`,
    );
  }
  const hyperdrive = await provisionHyperdrive(
    api,
    input.state.accountId,
    input.state.postgres?.hyperdrive.name ?? hyperdriveName(manifest, input.state.resourceNames),
    input.postgres.origin,
    log,
  );
  const placement = placementFor(input.postgres.origin);
  const start: DeploymentState = {
    ...input.state,
    postgres: {
      hyperdrive: { id: hyperdrive.id, name: hyperdrive.name },
      ...(input.state.fleet
        ? {}
        : { schema: input.state.postgres?.schema ?? SINGLE_CLIENT_SCHEMA }),
      ...(placement ? { placement } : {}),
    },
  };
  // Every resource the release declares, found or made (the same function an upgrade runs).
  const provisioned = await provisionDeployment(api, manifest, start, { log });
  const resources = provisioned.resources;
  const base: DeploymentState = {
    ...start,
    product: manifest.product,
    resources,
    ...(provisioned.resourceNames ? { resourceNames: provisioned.resourceNames } : {}),
  };
  const gateway = await provisionAiGateway({
    api,
    manifest,
    state: base,
    ...suppliedGatewayToken(input.secrets),
    log,
  });
  const state: DeploymentState = { ...base, vars: gateway.vars, ...gateway.state };
  const database = input.postgres.database;
  // Ready before traffic (docs/research/postgres-through-hyperdrive.md, 3): the database first,
  // then its migrations and the state, then the Workers.
  await database.prepare(bundle, log);
  const migrations = await database.migrate(bundle, log);
  await database.writeState(state);
  const deploy = await deployWorkers({
    api,
    bundle,
    state,
    secrets: mergeSecrets(input.secrets, gateway.secrets),
    ...(input.fleet ? { fleet: input.fleet } : {}),
    log,
  });
  return { state, database, migrations, deploy, warnings: gateway.warnings };
}
