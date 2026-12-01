// Every host in this repository, by id: what is deployed (stage 81, ADR 1002). The installer offers
// these (`--host`), and a release carries a bundle of each (scripts/release/build-release.ts
// `--hosts all`).
import type { HostDefinition } from "@composable-os/product";
import { host as composable } from "./composable/host.ts";
import { host as crm } from "./crm/host.ts";

export { HOSTED_PACKS_LEFT_OUT } from "./composable/host.ts";

export const hosts: Record<string, HostDefinition> = {
  [crm.id]: crm,
  [composable.id]: composable,
};

/** The host installed when none is named. */
export const DEFAULT_HOST = crm.id;

/**
 * The host a host of many clients (stage 66) is installed as, with `cos fleet install --host
 * composable` and every later `cos fleet` and `cos client` command.
 */
export const FLEET_HOST = composable.id;
