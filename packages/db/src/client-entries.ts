// Deciding the client at an entry of a many-client host (stage 66 step 4, ADR 0615): what the
// app's and the runner's entries call before anything else runs. Each entry decides the client
// from what only the host controls (the hostname a request reached, the name a wrapper gave a
// Durable Object, the props the host minted an entrypoint with, the client the app names to the
// runner, the scope a job's notice names: job-scopes.ts), then runs as today on that
// client's environment. An entry that cannot decide refuses: nothing runs with "no client" on a
// many-client host.
//
// On a single-client deployment every function here answers with the real `env` after one
// constant check (`REGISTRY` unbound), and reads nothing.
//
// Exported as `@composable-os/db/client-entries`, never from `@composable-os/db`.
import { previewCopyOf } from "./client-draft.ts";
import {
  type ClientAdmission,
  clientOf,
  envNameUse,
  type HostBindings,
  hasBindingWrapper,
  hostDirectory,
  hostMode,
  type Refusal,
  singleClientEnv,
} from "./client-environment.ts";
import { generationPart, isPropsProof, PROOF, RUNNER_CALLER } from "./client-proofs.ts";
import { type ClientId, type ClientRecord, isClientId, isSchemaBehind } from "./registry.ts";

/** Whether `env` is a many-client host's: one constant check, no read. */
export function servesManyClients(env: object): boolean {
  return hostMode(env) === "many";
}

// --- Refusals ------------------------------------------------------------------------------

/** Why a known client is not served right now, or null when it is. */
export type ClientRefusal = "paused" | "moving" | "updating";

/**
 * Whether the host serves `client` now: an active client whose database is at the code's schema.
 * A paused or moving client, and one whose schema is behind (stage 66, "The host refuses
 * requests for a client whose schema is behind"), get the "being updated" answer.
 */
export function clientRefusal(
  client: Pick<ClientRecord, "status" | "schemaVersion">,
  /** The version the code expects (the directory's `codeSchemaVersion`; the baseline's by default). */
  codeVersion?: number,
): ClientRefusal | null {
  if (client.status === "paused") return "paused";
  if (client.status === "moving") return "moving";
  if (isSchemaBehind(client, codeVersion)) return "updating";
  return null;
}

/**
 * The answer to a hostname the registry does not have: a plain 404 with nothing of the host or any
 * client in it, the same for every unknown name, before any other code runs.
 */
export function unknownHostResponse(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

const UPDATING_TEXT = "This service is being updated. Please try again in a few minutes.";

/**
 * The answer to a request for a client the host does not serve right now (paused, moving, or its
 * schema behind the code): 503 with Retry-After, the same words whatever the reason, so nothing
 * of the client's state is told. A browser gets a small page, anything else plain text.
 */
export function beingUpdatedResponse(request?: Request): Response {
  const headers = {
    "cache-control": "no-store",
    "retry-after": "120",
  };
  if (request?.headers.get("accept")?.includes("text/html")) {
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Being updated</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>Being updated</h1><p>${UPDATING_TEXT}</p></body></html>`,
      { status: 503, headers: { ...headers, "content-type": "text/html; charset=utf-8" } },
    );
  }
  return new Response(UPDATING_TEXT, {
    status: 503,
    headers: { ...headers, "content-type": "text/plain; charset=utf-8" },
  });
}

// --- A request, by its hostname --------------------------------------------------------------

/** What a request's entry runs with, or the response that ends it before any other code. */
export type RequestDecision<E> =
  | { env: E; client: ClientRecord | null; surface: string | null }
  | { response: Response };

/**
 * How an entry answers a refusal of the directory (ADR 0613's `Refusal`): a client paused, moving
 * or whose schema is behind the code gets "being updated" (stage 66 step 4, ADR 0615: the brief's
 * "a client that is paused, moving or whose schema is behind gets the 'being updated' answer");
 * an unknown or unverified hostname, or a client of another environment, the plain 404.
 */
export function refusalAnswer(refused: Refusal, request?: Request): Response {
  return refused === "unknown" || refused === "unverified"
    ? unknownHostResponse()
    : beingUpdatedResponse(request);
}

/**
 * The client a request reached, from its URL's hostname (the Host header the edge routed on),
 * and the environment to run it with. Single-client: the real `env`, nothing read. Many-client:
 * only a served client's environment (the directory refuses by default); a hostname of a surface
 * this Worker does not serve is the same 404 as an unknown one.
 */
export async function decideRequest<E extends HostBindings>(
  env: E,
  request: Request,
  surfaces: readonly string[],
): Promise<RequestDecision<E>> {
  const directory = hostDirectory(env);
  if (!directory) {
    // A single-client deployment's preview (stage 87 step 2): its own origin, `COS_PREVIEW_ORIGIN`,
    // runs in the draft scope over its preview copy's schema; every other request is the one client's.
    // The one client's environment (`singleClientEnv`: on Postgres, `DB` its schema's handle).
    const single = singleClientEnv(env);
    if (surfaces.includes("preview") && isSingleClientPreview(env, request)) {
      const draft = previewCopyOf(single)?.environment<E>();
      return draft
        ? { env: draft, client: null, surface: "preview" }
        : { response: unknownHostResponse() };
    }
    return { env: single, client: null, surface: null };
  }
  const admission = await directory.clientForHostname(new URL(request.url).hostname);
  if (!admission.served) return { response: refusalAnswer(admission.refused, request) };
  if (!surfaces.includes(admission.surface)) return { response: unknownHostResponse() };
  // The client's preview hostname runs in its draft scope: the copy as its database (ADR 1091).
  if (admission.surface === "preview") {
    const draft = previewCopyOf(admission.env)?.environment<E>();
    if (!draft) return { response: unknownHostResponse() };
    return { env: draft, client: admission.client, surface: "preview" };
  }
  return { env: admission.env, client: admission.client, surface: admission.surface };
}

/**
 * Whether a single-client deployment's request is for its preview origin (`COS_PREVIEW_ORIGIN`,
 * stage 87 step 2): the hostname it names, exactly (locally `preview.localhost`, on whatever port
 * the dev server has, as the desk's `desk.localhost`). None set, none is.
 */
export function isSingleClientPreview(env: object, request: Request): boolean {
  const origin = (env as { COS_PREVIEW_ORIGIN?: unknown }).COS_PREVIEW_ORIGIN;
  if (typeof origin !== "string" || !origin) return false;
  try {
    return new URL(origin).hostname === new URL(request.url).hostname;
  } catch {
    return false;
  }
}

// --- An entry that is told the client --------------------------------------------------------

/** Why an entry that was told a client cannot run as it. */
export class NoClientError extends Error {
  override name = "NoClientError";
  /** `unknown`: no client, or none the registry has; `updating`: a client not served now. */
  readonly reason: "unknown" | "updating";
  constructor(message: string, reason: "unknown" | "updating" = "unknown") {
    super(message);
    this.reason = reason;
  }
}

/** The answer an entry gives when it cannot run as the client it was told (a NoClientError). */
export function refusalResponse(error: unknown, request?: Request): Response {
  if (error instanceof NoClientError && error.reason === "updating") {
    return beingUpdatedResponse(request);
  }
  return unknownHostResponse();
}

/**
 * The environment for a client an entry was told (the runner by the app, a message's stamp, a
 * Workflow's params, an object's name, an entrypoint's props). Single-client: the real `env`, and
 * `client` must be null. Many-client: only a served client's (the directory's admission); any
 * refusal throws, unknown and unverified as "unknown", the others as "updating".
 */
export async function clientEnvironment<E extends HostBindings>(
  env: E,
  client: string | null | undefined,
): Promise<E> {
  const directory = hostDirectory(env);
  if (!directory) {
    if (client !== null && client !== undefined) {
      throw new NoClientError("A client was named on a single-client deployment");
    }
    return env;
  }
  if (!isClientId(client)) throw new NoClientError("No client: this entry refuses to run");
  const admission = await directory.environmentFor(client);
  if (admission.served) return admission.env;
  if (admission.refused === "unknown" || admission.refused === "unverified") {
    throw new NoClientError("Not a client of this host");
  }
  throw new NoClientError(`This client is not served now (${admission.refused})`, "updating");
}

// --- A client by id -----------------------------------------------------------------------

/** A client's admission by id, with its record even when it is refused. */
export async function admissionOf<E extends HostBindings>(
  env: E,
  client: ClientId,
): Promise<ClientAdmission<E>> {
  const directory = hostDirectory(env);
  if (!directory) throw new NoClientError("A client was named on a single-client deployment");
  return directory.environmentFor(client);
}

/** Whether an admission refuses a client for a while (it comes back), not for good. */
export function waitsForClient(admission: ClientAdmission<unknown>): boolean {
  return !admission.served && admission.refused !== "unknown" && admission.refused !== "unverified";
}

// --- Entrypoints a host mints with props -----------------------------------------------------

/** What an entrypoint minted for one client carries in its props on a many-client host. */
export interface MintedProps {
  client?: string | null;
  /** The host's proof of the client, its generation and `parts` (client-proofs.ts). */
  proof?: string | null;
}

/**
 * The environment an entrypoint minted by the host (`ctx.exports.X({ props })`, or a binding's
 * props set at deploy) runs with: the client in its props, only when their proof is the host's
 * (under the props key, or the one before a rotation) for `purpose`, the client, its current
 * generation and `parts`. Props cannot be changed by whoever holds the entrypoint (a gatekeeper,
 * a client's web app), and without the host's key no code can mint props that name another
 * client, even through `exports` (review of #512, S1). Props minted for a client id before it was
 * removed are no proof for a later client of the id (#515, S3). Many-client: refused without a
 * client or a valid proof.
 */
export async function propsClientEnvironment<E extends HostBindings>(
  env: E,
  props: MintedProps | undefined,
  purpose: string,
  ...parts: string[]
): Promise<E> {
  if (!servesManyClients(env)) return singleClientEnv(env);
  const client = props?.client ?? null;
  if (!isClientId(client)) throw new NoClientError("No client: this entry refuses to run");
  const admission = await admissionOf(env, client);
  const generation = admission.client?.secretGeneration ?? null;
  if (!isPropsProof(env, props?.proof, purpose, client, generationPart(generation), ...parts)) {
    throw new NoClientError("These props were not minted by the host for this client");
  }
  if (admission.served) return admission.env;
  if (!waitsForClient(admission)) throw new NoClientError("Not a client of this host");
  throw new NoClientError(`This client is not served now (${admission.refused})`, "updating");
}

// --- The runner's caller -------------------------------------------------------------------

/**
 * The props the deploy engine fixes on cos-app's binding to cos-runner on a many-client host
 * (step 7: `{ "binding": "RUNNER", "service": "cos-runner", "props": { "caller": "cos-app",
 * "proof": <runnerCallerProof> } }`). A binding's props are set by whoever uploads the Worker that
 * holds it, never by its code, and the proof needs the host's props key, so `callAs` refuses any
 * other caller: a Worker of the account that binds cos-runner on its own (a namespace Worker a
 * client's upload made, step 8), or code in the runner minting `exports.default` with copied
 * props.
 */
export function isRunnerCaller(props: unknown, env: object): boolean {
  if (!props || typeof props !== "object") return false;
  const { caller, proof } = props as { caller?: unknown; proof?: unknown };
  return caller === RUNNER_CALLER.caller && isPropsProof(env, proof, PROOF.runnerCaller);
}

export { clientAppProps, RUNNER_CALLER, runnerCallerProps } from "./client-proofs.ts";

// --- Gatekeepers ---------------------------------------------------------------------------

/**
 * Whether the gatekeeper bound as `binding` (`GATEKEEPER_<NAME>`) is offered in `env`. On a
 * many-client host a gatekeeper whose credentials or hook state belong to the whole deployment
 * is kept apart in `ENV_NAMES` with no wrapper (the one list, which the environment builder reads
 * too): it is in no client's environment, and here the reason says so. Single-client: whether it
 * is bound, as before.
 */
export function gatekeeperOffered(
  env: object,
  binding: string,
): { offered: true } | { offered: false; why: string } {
  const bound = Boolean((env as Record<string, unknown>)[binding]);
  if (clientOf(env) !== null) {
    const use = envNameUse(binding);
    if (use?.use === "kept-apart" && !hasBindingWrapper(binding)) {
      return {
        offered: false,
        why: `${binding} is not available on this host yet: it holds one account for every client (stage 66, ADR 0615)`,
      };
    }
    // Email sending sends a client's mail only from its own verified sender domains (ADR 0616,
    // "Email sending per client"): with none, it is not offered, and the gatekeeper refuses too.
    if (
      binding === "GATEKEEPER_EMAIL_SEND" &&
      !(env as { COS_SENDER_DOMAINS?: unknown }).COS_SENDER_DOMAINS
    ) {
      return {
        offered: false,
        why: `${binding} is not available to this business yet: it has no verified sender domain (the operator verifies one, ADR 0616)`,
      };
    }
  }
  return bound ? { offered: true } : { offered: false, why: `${binding} is not deployed here` };
}

// --- Secrets and addresses: each client's own, step 6 ----------------------------------------

/**
 * Why `name` cannot be read from `env`, when `env` is a client's environment and the name is one
 * of the secrets or addresses stage 66 step 6 fills in per client (`per-client` in ENV_NAMES):
 * until then a client's environment has none, and a place that needs one fails with this rather
 * than fall back to the deployment's single value, which would mix clients. Null otherwise
 * (a single-client deployment's `env`, or a value that is there).
 */
export function perClientMissing(env: object, name: string): string | null {
  if (clientOf(env) === null) return null;
  const value = (env as Record<string, unknown>)[name];
  if (typeof value === "string" && value.length > 0) return null;
  return `${name} is each client's own on a many-client host, and this client has none (its registry rows give none: a secret or an address, ADR 0616)`;
}

/** `perClientMissing` as a refusal: throws its reason, or does nothing. */
export function requirePerClient(env: object, name: string): void {
  const missing = perClientMissing(env, name);
  if (missing) throw new Error(missing);
}
