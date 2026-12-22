// Whose schema a job is in (stage 68 step 8, ADR 1310 decision 14). Jobs, workflow instances and
// schedule firings are rows in one schema: a client's, its builder draft's, or a single-client
// deployment's. A scope names that schema to the `worker` process, as the payload of the notice a
// commit that enqueued jobs sends and as what the tick visits:
//
// - a client's id, on a host of many clients;
// - `<client>~draft` (or `single~draft`), the builder's draft scope over the client's preview copy
//   (stage 87): its own jobs, run on the copy;
// - `single`, a single-client deployment's one schema.
//
// `scopeEnvironment` turns a scope back into the environment its jobs run in, or null when it is
// not served now (paused, moving, behind, gone, or a draft whose copy was thrown away): its jobs
// wait in its schema. Exported as `@composable-os/db/job-scopes`.
import { isDraftScope, previewCopyOf } from "./client-draft.ts";
import { admissionOf, clientRefusal } from "./client-entries.ts";
import {
  clientOf,
  type HostBindings,
  hostDirectory,
  singleClientEnv,
} from "./client-environment.ts";
import { isClientId } from "./registry.ts";

/** The scope of a single-client deployment's schema. */
export const SINGLE_SCOPE = "single";
const DRAFT_SUFFIX = "~draft";

/** The scope of the schema `env` writes to. */
export function jobScopeOf(env: object): string {
  const own = clientOf(env) ?? SINGLE_SCOPE;
  return isDraftScope(env) ? `${own}${DRAFT_SUFFIX}` : own;
}

/** The draft scope of a scope (`<scope>~draft`). */
export function draftScopeOf(scope: string): string {
  return scope.endsWith(DRAFT_SUFFIX) ? scope : `${scope}${DRAFT_SUFFIX}`;
}

/** A scope the worker serves now, and the environment its jobs run in. */
export interface ServedScope<E> {
  scope: string;
  env: E;
}

/**
 * The live scopes served now: a single-client deployment's one, or each active client of this
 * deployment at the code's schema. A paused, moving or behind client is left out: its work waits.
 * Draft scopes are woken by their notices and timers, not visited by the tick.
 */
export async function servedScopes<E extends HostBindings>(env: E): Promise<ServedScope<E>[]> {
  const directory = hostDirectory(env);
  if (!directory) return [{ scope: SINGLE_SCOPE, env: singleClientEnv(env) }];
  const snapshot = await directory.snapshot();
  const served: ServedScope<E>[] = [];
  for (const id of await directory.activeClients()) {
    const record = snapshot.clients.get(id);
    if (!record || clientRefusal(record, directory.codeSchemaVersion)) continue;
    const admission = await directory.environmentFor(id);
    if (admission.served) served.push({ scope: id, env: admission.env });
  }
  return served;
}

/** The environment a scope's jobs run in, or null when it is not served now. */
export async function scopeEnvironment<E extends HostBindings>(
  env: E,
  scope: string,
): Promise<E | null> {
  const draft = scope.endsWith(DRAFT_SUFFIX);
  const own = draft ? scope.slice(0, -DRAFT_SUFFIX.length) : scope;
  let live: E;
  if (own === SINGLE_SCOPE) {
    if (hostDirectory(env)) return null;
    live = singleClientEnv(env);
  } else {
    if (!isClientId(own) || !hostDirectory(env)) return null;
    const admission = await admissionOf(env, own);
    if (!admission.served) return null;
    live = admission.env;
  }
  if (!draft) return live;
  return previewCopyOf(live)?.environment<E>() ?? null;
}
