// Where a many-client host's registry is (stage 67 step 10): D1 or Postgres, chosen by
// `COS_REGISTRY`, and the registry's handle on Postgres. Apart from client-environment.ts (which
// re-exports it) so the registry's readers outside the directory (front.ts, workspace-transfer.ts,
// read by `cos` in Node too) do not load the client's environment and cos-client-db's Worker code.
import type { HostBindings } from "./client-environment-build.ts";
import type { CrmDb } from "./handle.ts";
import { hyperdriveConnection, REGISTRY_SCHEMA, registryDb } from "./postgres-fleet.ts";

/**
 * Where a many-client host's registry and its clients' databases are: D1 (the REGISTRY binding and
 * `cos-client-db`, stage 66) or one Postgres database through HYPERDRIVE (stage 67 step 10: the
 * `registry` schema and a schema per client), chosen by `COS_REGISTRY = "postgres"` until the
 * switch (step 14) leaves only the second.
 */
export type RegistryKind = "d1" | "postgres";

/** The value of `COS_REGISTRY` that puts a many-client host on Postgres. */
export const POSTGRES_REGISTRY = "postgres";

/**
 * Whether a host's registry is on Postgres. Fails closed on a deployment that says it is and
 * cannot be (no HYPERDRIVE), or that has both registries bound: one source of clients, never two.
 */
export function registryKind(env: object): RegistryKind | null {
  const bindings = env as Partial<HostBindings>;
  if (bindings.COS_REGISTRY === undefined) return bindings.REGISTRY ? "d1" : null;
  if (bindings.COS_REGISTRY !== POSTGRES_REGISTRY) {
    throw new Error(
      `COS_REGISTRY must be "${POSTGRES_REGISTRY}" when set (got ${JSON.stringify(bindings.COS_REGISTRY)})`,
    );
  }
  if (bindings.REGISTRY) {
    throw new Error("COS_REGISTRY is postgres and REGISTRY is bound: a host has one registry");
  }
  if (!bindings.HYPERDRIVE?.connectionString) {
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
 * The registry's handle on a host whose registry is on Postgres (`registryKind` is
 * `"postgres"`): for the registry's readers on a request's path besides the directory (cos-front's
 * lookup, a workspace transfer's admission, the host's health). `registrySchema` is for tests.
 */
export function postgresRegistryOf(env: object, options: { registrySchema?: string } = {}): CrmDb {
  return registryDb(fleetConnection(env), options.registrySchema ?? REGISTRY_SCHEMA);
}
