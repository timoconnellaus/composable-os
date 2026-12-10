// Whether a host serves many clients (`COS_REGISTRY = "postgres"`), and the registry's handle: a
// schema in the deployment's one Postgres database. Apart from client-environment.ts (which
// re-exports it) so the registry's readers outside the directory (front.ts, workspace-transfer.ts,
// read by `cos` in Node too) do not load the client's environment.
import type { HostBindings } from "./client-environment-build.ts";
import type { CrmDb } from "./handle.ts";
import { hyperdriveConnection, REGISTRY_SCHEMA, registryDb } from "./postgres-fleet.ts";

/**
 * Where a many-client host's registry and its clients' databases are: one Postgres database
 * through HYPERDRIVE (the `registry` schema and a schema per client).
 */
export type RegistryKind = "postgres";

/** The value of `COS_REGISTRY` on a host of many clients. */
export const POSTGRES_REGISTRY = "postgres";

/**
 * Whether a host has a registry (it serves many clients), or null (one client). Fails closed on a
 * deployment that says it has one and cannot reach it (no HYPERDRIVE). Called at a Worker's load
 * (the runner's client scope, the app's video host), so it only looks for the binding: reading
 * Hyperdrive's `connectionString` there is refused by the runtime (fleet staging check
 * 48428416391); the connection is read on a request's path (`fleetConnection`).
 */
export function registryKind(env: object): RegistryKind | null {
  const bindings = env as Partial<HostBindings>;
  if (bindings.COS_REGISTRY === undefined) return null;
  if (bindings.COS_REGISTRY !== POSTGRES_REGISTRY) {
    throw new Error(
      `COS_REGISTRY must be "${POSTGRES_REGISTRY}" when set (got ${JSON.stringify(bindings.COS_REGISTRY)})`,
    );
  }
  if (bindings.HYPERDRIVE === undefined || bindings.HYPERDRIVE === null) {
    throw new Error("COS_REGISTRY is postgres without a HYPERDRIVE binding: no registry to read");
  }
  return "postgres";
}

/** The connection to the fleet's Postgres database through `HYPERDRIVE`, one per binding. */
export function fleetConnection(env: object) {
  const binding = (env as Partial<HostBindings>).HYPERDRIVE;
  if (!binding?.connectionString) {
    throw new Error("COS_REGISTRY is postgres without a HYPERDRIVE binding: no registry to read");
  }
  return hyperdriveConnection(binding, {
    onError: (error) => console.warn(`a Postgres connection ended: ${error.message}`),
  });
}

/**
 * The registry's handle on a host of many clients (`registryKind` is `"postgres"`): for the registry's readers on a request's path besides the directory (cos-front's
 * lookup, a workspace transfer's admission, the host's health). `registrySchema` is for tests.
 */
export function postgresRegistryOf(env: object, options: { registrySchema?: string } = {}): CrmDb {
  return registryDb(fleetConnection(env), options.registrySchema ?? REGISTRY_SCHEMA);
}
