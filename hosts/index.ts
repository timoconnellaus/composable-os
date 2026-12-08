// Every host in this repository, by id: what is deployed (stage 81, ADR 1002). The installer offers
// these (`--host`), and a release carries a bundle of each (scripts/release/build-release.ts
// `--hosts all`).
import type { HostDefinition } from "@composable-os/product";
import { host as composable } from "./composable/host.ts";
import { host as crm } from "./crm/host.ts";
import { host as fixture } from "./fixture/host.ts";

export { HOSTED_PACKS_LEFT_OUT } from "./composable/host.ts";

export const hosts: Record<string, HostDefinition> = {
  [crm.id]: crm,
  [composable.id]: composable,
  [fixture.id]: fixture,
};

/**
 * The host a build is for when none is named (stage 92 Part D): the fixture, the one
 * hosts/active.ts points at. Build scripts load it when COS_HOST is unset, so it is always the
 * host the unaliased build bundles.
 */
export const BUILD_HOST = fixture.id;

/**
 * The host the CLI installs when none is named (`cos install`, `cos create`'s release,
 * `client generate`): the CRM, which a business runs. Step 3 of stage 92 takes the host from the
 * release instead.
 */
export const DEFAULT_HOST = crm.id;

/**
 * The host a host of many clients (stage 66) is installed as, with `cos fleet install --host
 * composable` and every later `cos fleet` and `cos client` command.
 */
export const FLEET_HOST = composable.id;
