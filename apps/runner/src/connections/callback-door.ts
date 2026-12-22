// The door for a provider's callback on a host of many clients (ADR 1600, issue #924). A callback
// at the deployment's one address (`COS_CALLBACK_HOSTNAME`) arrives with no client: the hostname is
// the host's own. Which client's gatekeeper answers it is named by the callback's `state`
// (`@composable-os/db/callbacks`): the client's id, MACed under that client's own secret when its
// connect flow began. The door:
//
// 1. takes only a GET with exactly one `state` that reads as a named state;
// 2. asks for the named client's environment, which only a served client has;
// 3. checks the MAC with that client's secret, for this vendor and this inner state;
// 4. hands the request to that client's gatekeeper with the gatekeeper's own state in place of
//    the named one, so the gatekeeper checks its flow exactly as on a host of one business.
//
// Every refusal is the same plain 404, whichever step refused: a caller learns nothing of which
// clients there are, which are served now, or how close a forged state came. The name routes and
// authorises nothing: the flow's single-use token, checked in the client's own schema, still
// decides whether anything happens.
import {
  callbackStateIsFrom,
  type NamedCallbackState,
  readCallbackState,
} from "@composable-os/db/callbacks";

export interface CallbackDoorParts<E> {
  /** The environment of a served client by its id, or null: unknown, unverified, paused, moving. */
  environmentOf(client: string): Promise<E | null>;
  /** `request` at the client's own gatekeeper door (`gatekeeperFetch`), in its scope. */
  fetchAs(env: E, vendor: string, request: Request): Promise<Response>;
}

const notFound = () => new Response("Not found", { status: 404 });

/** The named state of a callback, or null when the request is not one the door takes. */
function namedStateOf(request: Request): { url: URL; named: NamedCallbackState } | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const states = url.searchParams.getAll("state");
  if (states.length !== 1) return null;
  const named = readCallbackState(states[0]);
  return named ? { url, named } : null;
}

/** Answers a provider's callback for `vendor` at the deployment's one address. */
export async function answerCallback<E extends object>(
  vendor: string,
  request: Request,
  parts: CallbackDoorParts<E>,
): Promise<Response> {
  const read = namedStateOf(request);
  if (!read) return notFound();
  const env = await parts.environmentOf(read.named.client);
  if (!env) return notFound();
  const ours = await callbackStateIsFrom(
    env as { CALLBACK_STATE_SECRET?: string },
    vendor,
    read.named,
  );
  if (!ours) return notFound();
  // The gatekeeper reads its own state, as it sent it.
  read.url.searchParams.set("state", read.named.inner);
  const inner = new Request(read.url, { method: "GET", headers: request.headers });
  return parts.fetchAs(env, vendor, inner);
}
