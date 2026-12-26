// What a tick in Settings → Messages means: one kind of message, and the ways it goes. A kind is on
// while it goes at least one way. One about something booked or paid for always goes by email while
// it is on (the host refuses otherwise, ADR 2082); any other may go without email.
import type { CoreInput, CoreOutput } from "@composable-os/core";

export type MessageKind = CoreOutput<"routineMail.get">["kinds"][number];
export type MessageWay = MessageKind["channels"][number]["channel"];
type Change = Pick<CoreInput<"routineMail.settings.update">, "kinds" | "channels">;

/** The ways in the order they are drawn, with their column's name. */
export const MESSAGE_WAYS: readonly { way: MessageWay; label: string }[] = [
  { way: "push", label: "App" },
  { way: "email", label: "Email" },
  { way: "text", label: "Text" },
];

/** Whether a kind goes a way now; null when it never does. */
export function goesBy(kind: MessageKind, way: MessageWay): boolean | null {
  return kind.channels.find((c) => c.channel === way)?.on ?? null;
}

/** The change that turns one way of a kind on or off, and the kind itself with it. */
export function wayChange(kind: MessageKind, way: MessageWay, on: boolean): Change {
  const after = new Map(kind.channels.map((c) => [c.channel, c.channel === way ? on : c.on]));
  // One about something booked goes by email whenever it goes at all; without it, it is off.
  if (kind.essential && way !== "email" && on) after.set("email", true);
  const goes = kind.essential ? after.get("email") === true : [...after.values()].some(Boolean);
  if (!goes) return { kinds: { [kind.id]: false } };
  const channels: { email?: boolean; text?: boolean; push?: boolean } = {};
  for (const [channel, value] of after) {
    if (channel === "email" && kind.essential) continue;
    channels[channel] = value;
  }
  return {
    ...(kind.on ? {} : { kinds: { [kind.id]: true } }),
    ...(Object.keys(channels).length ? { channels: { [kind.id]: channels } } : {}),
  };
}
