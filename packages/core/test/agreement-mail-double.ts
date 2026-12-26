// The email gatekeeper as the host's callAsHost reaches it, for the tests of the host's own
// agreements mail: the copies (agreement-copy.test.ts) and the asks (agreement-ask.test.ts).
import {
  type ActingUser,
  type IntegrationCallResult,
  type IntegrationRuntime,
  invoke,
  newId,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context } from "./helpers.ts";

type Mode = "apply" | "pending" | "crash" | "retryable" | "unknown" | "invalid" | "deny" | "full";
export interface Sent {
  to: string[];
  subject: string;
  text: string;
  agreement?: Record<string, unknown>;
  idempotencyKey?: string;
}

/**
 * What email-send and the integration host do with the host's agreements mail (ADR 0574, ADR
 * 0645): a known key answers the first send's receipt and sends nothing more; one still waiting
 * for a person is answered with that person's pending approval again; one turned down (by a
 * person, or the floor) is refused. `crash` delivers and then fails before answering, as a host
 * that dies mid-call. `approve` and `turnDown` stand in for a person deciding a waiting one.
 */
export function mailDouble(payments: IntegrationRuntime) {
  const delivered: Sent[] = [];
  const calls: { purpose: string; message: Sent }[] = [];
  const keys = new Map<
    string,
    { id: number; state: "sent" | "waiting" | "unsent" | "turned_down"; message: Sent }
  >();
  const modes: Mode[] = [];
  let next = 0;
  const waiting = (id: number): IntegrationCallResult["pending"][number] => ({
    status: "pending_approval",
    changeSetId: "chs_x",
    actionId: `act_${id}`,
    operation: "outbound",
    provisionalIds: [],
    dependsOn: [],
    expiresAt: "2099-01-01T00:00:00.000Z",
    simulated: null,
    message: "waiting",
  });
  const runtime: IntegrationRuntime = {
    ...payments,
    async callAsHost(input): Promise<IntegrationCallResult> {
      if (input.method !== "send") {
        return (payments.callAsHost as NonNullable<IntegrationRuntime["callAsHost"]>)(input);
      }
      const message = input.args[0] as Sent;
      calls.push({ purpose: input.purpose, message });
      if (message.agreement && input.purpose !== "agreements") {
        throw new Error("Invalid email: agreement is attached only by the host");
      }
      const key = message.idempotencyKey;
      const known = key ? keys.get(key) : undefined;
      if (known) {
        if (known.state === "turned_down") {
          throw new Error("Refused: this email was turned down or failed, and is not sent again.");
        }
        return {
          value: { status: known.state === "sent" ? "sent" : "pending", id: known.id },
          pending: known.state === "waiting" ? [waiting(known.id)] : [],
          applied: [],
        };
      }
      const mode = modes.shift() ?? "apply";
      if (mode === "invalid") throw new Error("Invalid email: agreement.title must be a line.");
      if (mode === "full") {
        throw new Error(
          "Too many pending actions; approve or reject some in the approval queue first.",
        );
      }
      next += 1;
      const id = next;
      const action = { action: id, actionKind: "email.agreement", title: "Send email" };
      if (mode === "pending") {
        if (key) keys.set(key, { id, state: "waiting", message });
        return { value: { status: "pending", id }, pending: [waiting(id)], applied: [] };
      }
      if (mode === "deny") {
        if (key) keys.set(key, { id, state: "turned_down", message });
        return { value: { status: "pending", id }, pending: [], applied: [], denied: [id] };
      }
      if (mode === "retryable" || mode === "unknown") {
        if (key)
          keys.set(key, { id, state: mode === "unknown" ? "turned_down" : "unsent", message });
        return {
          value: { status: "pending", id },
          pending: [],
          applied: [],
          failed: [
            {
              ...action,
              outcome: mode,
              message: mode === "retryable" ? "Email Service refused for now" : "connection reset",
            },
          ],
        };
      }
      delivered.push(message);
      if (key) keys.set(key, { id, state: "sent", message });
      if (mode === "crash") throw new Error("The integration host stopped answering");
      return { value: { status: "sent", id }, pending: [], applied: [action] };
    },
  };
  /** A person approves the send waiting under `key`: it goes. */
  const approve = (key: string) => {
    const entry = keys.get(key);
    if (entry?.state !== "waiting") throw new Error(`nothing waits under ${key}`);
    entry.state = "sent";
    delivered.push(entry.message);
  };
  /** A person turns it down (or the approval expires). */
  const turnDown = (key: string) => {
    const entry = keys.get(key);
    if (entry) entry.state = "turned_down";
  };
  return { runtime, delivered, calls, modes, approve, turnDown };
}

/** An email account connected, and set as where the host sends from. */
export async function connectMail(admin: ActingUser): Promise<void> {
  const connection = newId("connection");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
    connection,
    admin.id,
    JSON.stringify([
      {
        key: "k1",
        url: "email-send://sender/crm%40example.com",
        pattern: "email-send://sender/:address",
        title: "Mail",
        tsType: "X",
        bindingName: "X",
      },
    ]),
    now,
    now,
  );
  await invoke("notification.updateDeliverySettings", { email: connection }, context(admin));
}
