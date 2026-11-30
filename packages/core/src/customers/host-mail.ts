// The host's built-in mail on a host of many clients (ADR 0991): once the operator has verified a
// sender domain for a client (`cos client sender verify`, ADR 0616), the client's host sends its
// own mail (sign-in codes, invite notices, a declined erase request) from `no-reply@<domain>`,
// with no admin setting anything up.
//
// - It is not a connection anyone made. The runner keeps it, in the integration host object
//   `con_host_mail` of that client, from the client's own environment (`COS_SENDER_DOMAINS`, the
//   registry's verified rows) and nothing else: no operation, route, tool, extension or AI can
//   make, bind, change or call it, and it has no row in core_integration_connection.
// - It is used while no human admin has chosen a connection for the host's mail
//   (customer.settings `emailConnectionId`): choosing one wins; choosing none again comes back to it.
// - Unverifying or removing the domain stops it: the host reports no sender, and the gatekeeper
//   re-reads the domains at every send and apply, so one still bound, or waiting for approval, is
//   refused.
// - A single-client deployment has none (`hostMail` answers null there).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { loadCustomerEmailConnection } from "./settings.ts";

/** The connection id of the built-in mail. Never made by `newId` (a ULID), so never a real row. */
export const HOST_MAIL_CONNECTION_ID = "con_host_mail";

/** The sender's local part: nobody reads replies to it (it has no inbox). */
export const HOST_MAIL_LOCAL_PART = "no-reply";

/** The sender address for a verified domain. */
export function hostMailAddress(domain: string): string {
  return `${HOST_MAIL_LOCAL_PART}@${domain}`;
}

/**
 * The built-in mail as the runner keeps it now: its sender and the bound resource to send
 * through, or, while the client has no verified sender domain, why there is none.
 */
export type HostMailSender =
  | { address: string; resource: string; problem: null }
  | { address: null; resource: null; problem: string };

/** What a client with no verified sender domain is told (U9: nothing it cannot act on). */
export const HOST_MAIL_NOT_SET_UP =
  "your host has not set up email for this business yet (ask your provider)";

/**
 * The built-in mail, or null when this deployment has none (a single-client one, or a runtime
 * without it). A failure to ask is a problem, never a sender.
 */
export async function loadHostMailSender(
  runtime: Pick<IntegrationRuntime, "hostMail"> | undefined,
): Promise<HostMailSender | null> {
  if (!runtime?.hostMail) return null;
  try {
    return (await runtime.hostMail()) ?? null;
  } catch (error) {
    console.error(
      "host mail: could not be checked",
      error instanceof Error ? error.message : error,
    );
    return {
      address: null,
      resource: null,
      problem: "your host's mail could not be checked just now (try again in a minute)",
    };
  }
}

/**
 * The built-in mail only when it would be used: none while a human admin has chosen a connection
 * for the host's mail (which wins), so a send or a readiness check then asks the runner nothing.
 */
export async function hostMailSenderInUse(
  db: Kysely<CoreDatabase>,
  runtime: Pick<IntegrationRuntime, "hostMail"> | undefined,
): Promise<HostMailSender | null> {
  if ((await loadCustomerEmailConnection(db)) !== null) return null;
  return loadHostMailSender(runtime);
}
