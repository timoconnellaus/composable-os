// What can happen to a person that no record says by itself (stage 187, ADR 2472): the host's own
// code names it on the change it records, and a card on a board moves by it as by a pack's signal.

export interface HostSignal {
  id: string;
  label: string;
  description: string;
  /** The heading it is chosen under. */
  group: string;
}

/** Someone who has never joined writes to the business in the app for the first time. */
export const CHAT_STARTED = "chat.started";

export const HOST_SIGNALS: readonly HostSignal[] = [
  {
    id: CHAT_STARTED,
    label: "New chat",
    description: "Someone who hasn't joined messages you for the first time.",
    group: "Messages",
  },
];
