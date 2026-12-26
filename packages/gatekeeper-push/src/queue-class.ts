// Which of the host's queues a push session belongs to (ADR 2080, as the text gatekeeper's). The
// integration host opens a queue for its own work with one purpose and answers for it; every other
// caller answers none and is refused. The class is read from the queue, never from the message.

/** Why a caller is refused: the same words for every one. */
export const REFUSED =
  "Refused: an alert goes only from the host's own messages to customers and notices to staff (ADR 2080).";

/** Whether the queue is the host's own alerts: a customer's (`push`) or a member of staff's. */
export async function isHostAlerts(queue: unknown): Promise<boolean> {
  try {
    const target = queue as { hostPurpose?: () => Promise<unknown> };
    if (typeof target.hostPurpose !== "function") return false;
    // Called as a method: on an RPC stub, `.call` would itself be a remote call.
    const purpose = await target.hostPurpose();
    return purpose === "push" || purpose === "staff-push";
  } catch {
    return false;
  }
}
