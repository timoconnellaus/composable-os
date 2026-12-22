// The resources a deployment has, made to be what a release declares: one function for an install
// (`installRelease`, `cos install`), an upgrade (`runUpdate`, the self-updater, `cos upgrade`) and
// a fleet's upgrade (`cos fleet upgrade`), so a resource a later release adds (a
// resource no install before it made) is created on a deployment that exists exactly as
// on a new one, and recorded in its state where an install records it.
//
// Every resource is found by its deployed name before anything is created, so a re-run after a
// partial failure finds what the first run made. An upgrade asks only for what its state does not
// record (`only: "missing"`): a resource that exists is never sent a hint, moved, made again or
// deleted.
//
// A Workflow is made by the deploy (`putWorkflow`), not here, and named in its binding: what this
// decides is its deployed name, recorded in `resourceNames` as a provisioned resource's is.
import type { CloudflareClient } from "./cloudflare.ts";
import {
  type DeploymentState,
  type Log,
  neededResources,
  type ProvisionOptions,
  provisionResources,
} from "./deploy.ts";
import { fleetDeploymentNames, provisionFleet } from "./fleet.ts";
import type { ReleaseManifest, ResourceEntry } from "./manifest.ts";

/** What of a deployment's state its resources are provisioned from. */
export type ProvisionState = Pick<
  DeploymentState,
  | "accountId"
  | "gatekeepers"
  | "ai"
  | "fleet"
  | "postgres"
  | "resources"
  | "resourceNames"
  | "locationHint"
> &
  Partial<Pick<DeploymentState, "workerNames">>;

export interface ProvisionedDeployment {
  /** The state's resources with every one provisioned now added (`D1_ID(demo)` → its id). */
  resources: Record<string, string>;
  /** The state's resource names with the deployed name of each new resource added, if any. */
  resourceNames?: Record<string, string>;
}

/** A resource the state does not record yet: one the release adds since the deployment was made. */
export function isNewResource(r: ResourceEntry, state: Pick<DeploymentState, "resources">) {
  return (
    !r.implicit && Boolean(r.placeholder) && !((r.placeholder ?? "").slice(1) in state.resources)
  );
}

/**
 * Finds or creates the resources `manifest` declares for this deployment (and, on a fleet, the
 * fleet's own), each under its deployed name. A resource the state does not name yet takes the
 * name the deployment's other resources were given (`-staging` on a staging fleet, a client
 * product's prefix), never the release's own when the deployment renamed the rest. With
 * `only: "missing"`, only resources the state does not record are looked for.
 */
export async function provisionDeployment(
  api: CloudflareClient,
  manifest: ReleaseManifest,
  state: ProvisionState,
  options: { log?: Log; only?: "all" | "missing"; retryDelayMs?: number } = {},
): Promise<ProvisionedDeployment> {
  const log = options.log ?? (() => {});
  const needed = neededResources(manifest, state.gatekeepers, state);
  const names: Record<string, string> = { ...state.resourceNames };
  for (const r of needed) {
    if (r.name in names || !isNewResource(r, state)) continue;
    const deployed = newResourceName(manifest, state, r.name);
    if (deployed !== r.name) names[r.name] = deployed;
  }
  await nameWorkflows(api, manifest, state, needed, names);
  const wanted =
    options.only === "missing" ? needed.filter((r) => isNewResource(r, state)) : needed;
  const provisionOptions: ProvisionOptions = {
    locationHint: state.locationHint,
    ...(options.retryDelayMs !== undefined ? { retryDelayMs: options.retryDelayMs } : {}),
  };
  const resources = {
    ...state.resources,
    ...(await provisionResources(api, state.accountId, wanted, log, names, provisionOptions)),
    // A fleet's own: the registry, the exports bucket, its queues (stage 66 step 7).
    ...(state.fleet
      ? await provisionFleet(api, manifest, state, log, { only: options.only ?? "all" })
      : {}),
  };
  return {
    resources,
    ...(Object.keys(names).length || state.resourceNames ? { resourceNames: names } : {}),
  };
}

/**
 * Names each Workflow `names` does not record yet (issue COS-30): one the deployment already runs
 * under the release's name (its own Worker's, made by an upgrade before this) keeps it and is
 * recorded; any other is new and named as the deployment's other resources (`-staging`, a client
 * product's prefix). A Workflow of that name another Worker runs (live's, seen from staging) is
 * not this deployment's. Only when the deployment's name differs from the release's is Cloudflare
 * asked: otherwise both answers are the release's name and nothing is recorded.
 */
async function nameWorkflows(
  api: CloudflareClient,
  manifest: ReleaseManifest,
  state: ProvisionState,
  needed: ResourceEntry[],
  names: Record<string, string>,
): Promise<void> {
  const unnamed = needed
    .filter((r) => r.type === "workflow" && !(r.name in names))
    .map((r) => ({ name: r.name, deployed: newResourceName(manifest, state, r.name) }))
    .filter((w) => w.deployed !== w.name);
  if (!unnamed.length) return;
  const existing = await api.listWorkflows(state.accountId);
  for (const w of unnamed) {
    const owner = workflowOwner(manifest, w.name);
    const own = owner ? (state.workerNames?.[owner] ?? owner) : undefined;
    const running = existing.some((f) => f.name === w.name && own && f.script_name === own);
    names[w.name] = running ? w.name : w.deployed;
  }
}

/** The release's Worker that defines Workflow `name` with its own class (no other `script_name`). */
function workflowOwner(manifest: ReleaseManifest, name: string): string | undefined {
  return manifest.workers.find((worker) =>
    worker.bindings.some((b) => {
      const flow = b as { type: string; workflow_name?: unknown; script_name?: unknown };
      return (
        flow.type === "workflow" &&
        flow.workflow_name === name &&
        (flow.script_name === undefined || flow.script_name === worker.name)
      );
    }),
  )?.name;
}

/**
 * The deployed name of a resource a deployment does not have yet: a fleet's, as its install names
 * them (`-staging` on staging); otherwise the prefix its other resources were renamed with (a
 * client product's `composable-media` → `gym-media` makes `composable-draft` → `gym-draft`), or
 * the release's name when they kept theirs.
 */
export function newResourceName(
  manifest: ReleaseManifest,
  state: Pick<DeploymentState, "fleet" | "resourceNames">,
  name: string,
): string {
  if (state.fleet) {
    return fleetDeploymentNames(manifest, state.fleet.environment).resources[name] ?? name;
  }
  const prefix = renamedPrefix(state.resourceNames ?? {});
  return prefix && name.startsWith(prefix.from)
    ? `${prefix.to}${name.slice(prefix.from.length)}`
    : name;
}

/**
 * The prefix a deployment's resource names were renamed with (`composable-` → `gym-staging-`),
 * read from its name map: the release prefix and deployed prefix that most of its renamed
 * resources share, each ending at a hyphen. Null when none was renamed by a prefix.
 */
export function renamedPrefix(names: Record<string, string>): { from: string; to: string } | null {
  const counts = new Map<string, { from: string; to: string; n: number }>();
  for (const [from, to] of Object.entries(names)) {
    if (from === to) continue;
    let same = 0;
    while (
      same < from.length &&
      same < to.length &&
      from[from.length - 1 - same] === to[to.length - 1 - same]
    ) {
      same++;
    }
    // The shared end, from just after a hyphen both prefixes end with.
    const tail = from.slice(from.length - same);
    const cut = tail.indexOf("-");
    if (cut < 0) continue;
    const rest = tail.slice(cut + 1);
    if (!rest) continue;
    const pair = {
      from: from.slice(0, from.length - rest.length),
      to: to.slice(0, to.length - rest.length),
    };
    const key = `${pair.from}\u0000${pair.to}`;
    const seen = counts.get(key) ?? { ...pair, n: 0 };
    seen.n++;
    counts.set(key, seen);
  }
  let best: { from: string; to: string; n: number } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best ? { from: best.from, to: best.to } : null;
}
