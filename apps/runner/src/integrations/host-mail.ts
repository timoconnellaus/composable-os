// The host's built-in mail on a host of many clients (ADR 0990): `no-reply@<domain>` for a client
// whose sender domain the operator verified (`cos client sender verify`, ADR 0616), kept by the
// runner in that client's integration host object `con_host_mail`, with no admin setting anything
// up. The domain comes from the client's own environment (`COS_SENDER_DOMAINS`, the registry's
// verified rows) and nothing else, exactly as every email-send bind, send and apply reads it.
import {
  HOST_MAIL_CONNECTION_ID,
  HOST_MAIL_NOT_SET_UP,
  type HostMailSender,
  hostMailAddress,
} from "@composable-os/core";
import { clientSenderDomains } from "./senders.ts";

/**
 * Whether an integration host is the built-in mail of a client that has a verified sender domain
 * now: the object `con_host_mail` whose meta only `ensureHostMail` wrote.
 */
export function isBuiltInHostMail(
  env: object,
  meta: { connectionId: string; builtIn?: true },
): boolean {
  return (
    meta.builtIn === true &&
    meta.connectionId === HOST_MAIL_CONNECTION_ID &&
    (clientSenderDomains(env)?.length ?? 0) > 0
  );
}

/**
 * The built-in mail as it is now, made, rebound or unbound to match the client's verified sender
 * domains: the first of them (they come sorted), or none. Null on a single-client deployment.
 */
export async function hostMail(env: Env): Promise<HostMailSender | null> {
  const domains = clientSenderDomains(env);
  if (domains === null) return null;
  const domain = domains[0];
  const address = domain ? hostMailAddress(domain) : null;
  const bound =
    await env.INTEGRATION_HOST.getByName(HOST_MAIL_CONNECTION_ID).ensureHostMail(address);
  if (!address || !bound) return { address: null, resource: null, problem: HOST_MAIL_NOT_SET_UP };
  return { address, resource: bound.resource, problem: null };
}
