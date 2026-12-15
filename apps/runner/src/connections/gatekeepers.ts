// The gatekeeper modules the connections process offers (stage 73). A provider whose module is not
// here yet still runs as its Worker until its step moves it (the spec's steps 5 and 6).
import type { Gatekeeper } from "./gatekeeper.ts";
import { googleGatekeeper, microsoftGatekeeper } from "./modules/calendar.ts";
import { fakeGatekeeper } from "./modules/fake.ts";
import { paymentsGatekeeper } from "./modules/payments.ts";
import { webhookGatekeeper } from "./modules/webhook.ts";
import { ConnectionsProcess } from "./process.ts";
import { secretKey } from "./seal.ts";
import { connectionsBinding, inProcessTransport } from "./transport.ts";

export const GATEKEEPERS: readonly Gatekeeper[] = [
  fakeGatekeeper,
  googleGatekeeper,
  microsoftGatekeeper,
  paymentsGatekeeper,
  webhookGatekeeper,
];

/**
 * The connections process for `env`, opened with `CONNECTIONS_KEY` (base64 of 32 bytes; the
 * process refuses to start without it). `resolve` gives a client scope's environment.
 */
export async function connectionsProcess(
  env: Env,
  keyText: string | undefined,
  resolve?: (scope: string) => Promise<Env | null>,
): Promise<ConnectionsProcess> {
  const key = await secretKey(keyText);
  return new ConnectionsProcess({ env, key, gatekeepers: GATEKEEPERS, resolve });
}

/** The process as an in-process binding (development's `all` role and the tests). */
export function inProcessConnections(process: ConnectionsProcess) {
  return connectionsBinding(inProcessTransport(process));
}
