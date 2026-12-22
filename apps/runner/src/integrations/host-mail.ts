// The host's built-in mail on a host of many clients (ADR 0991): `no-reply@<domain>` for a client
// whose sender domain the operator verified (`cos client sender verify`, ADR 0616), kept by the
// connections process as the connection `con_host_mail` (stage 73 step 6), with no admin setting
// anything up. The domain comes from the client's own environment (`COS_SENDER_DOMAINS`, the registry's
// verified rows) and nothing else, exactly as every email-send bind, send and apply reads it.
import { HOST_MAIL_CONNECTION_ID } from "@composable-os/core";
import { clientSenderDomains } from "./senders.ts";

/**
 * Whether a connection is the built-in mail of a client that has a verified sender domain now:
 * `con_host_mail`, whose meta only the connections process's `ensureHostMail` wrote.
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
