// Which of the host's queues a doors session belongs to (ADR 2500, as the push gatekeeper's). The
// class is read from the queue, never from what the caller says.

/** Why a caller is refused: the same words for every one. */
export const REFUSED =
  "Refused: a door is opened, and who may open it is set, only by the host for a person (ADR 2500).";

export async function isHostDoors(queue: unknown): Promise<boolean> {
  try {
    const target = queue as { hostPurpose?: () => Promise<unknown> };
    if (typeof target.hostPurpose !== "function") return false;
    // Called as a method: on an RPC stub, `.call` would itself be a remote call.
    return (await target.hostPurpose()) === "doors";
  } catch {
    return false;
  }
}
