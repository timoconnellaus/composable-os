// A stream's look (stage 102, ADR 1350): the colours and icons one can have, by the keys a stream
// stores. No red: red is what needs attention. The index's field options and the blocks that draw a
// stream both read these, so a key means one thing everywhere.

/** A stream's colours, in the order they are offered. */
export const STREAM_COLOURS = [
  { value: "purple", label: "Purple", hex: "#7c3aed" },
  { value: "indigo", label: "Indigo", hex: "#4338ca" },
  { value: "blue", label: "Blue", hex: "#2563eb" },
  { value: "sky", label: "Sky blue", hex: "#38bdf8" },
  { value: "teal", label: "Teal", hex: "#0f766e" },
  { value: "green", label: "Green", hex: "#15803d" },
  { value: "lime", label: "Lime", hex: "#a3e635" },
  { value: "yellow", label: "Yellow", hex: "#facc15" },
  { value: "orange", label: "Orange", hex: "#f97316" },
  { value: "pink", label: "Pink", hex: "#db2777" },
  { value: "brown", label: "Brown", hex: "#78502f" },
  { value: "grey", label: "Grey", hex: "#52525b" },
] as const;
export type StreamColour = (typeof STREAM_COLOURS)[number]["value"];

/** A stream's icons, in the order they are offered. A block draws each by its key. */
export const STREAM_ICONS = [
  { value: "weight", label: "Weight" },
  { value: "dumbbell", label: "Dumbbell" },
  { value: "arm", label: "Arm" },
  { value: "person", label: "Person" },
  { value: "flame", label: "Flame" },
  { value: "timer", label: "Timer" },
  { value: "heart", label: "Heart rate" },
  { value: "bike", label: "Bike" },
  { value: "feet", label: "Footprints" },
  { value: "waves", label: "Waves" },
  { value: "flower", label: "Flower" },
  { value: "leaf", label: "Leaf" },
  { value: "moon", label: "Moon" },
  { value: "mountain", label: "Mountain" },
  { value: "target", label: "Target" },
  { value: "trophy", label: "Trophy" },
  { value: "zap", label: "Lightning" },
  { value: "music", label: "Music" },
  { value: "users", label: "People" },
  { value: "activity", label: "Pulse" },
] as const;
export type StreamIcon = (typeof STREAM_ICONS)[number]["value"];

const options = (list: readonly { value: string; label: string }[]) =>
  list.map(({ value, label }) => ({ value, label }));
export const STREAM_COLOUR_OPTIONS = options(STREAM_COLOURS);
export const STREAM_ICON_OPTIONS = options(STREAM_ICONS);

/** A colour's hex by its key; grey for a key not known, or none. */
export const streamHex = (colour: string | null | undefined): string =>
  STREAM_COLOURS.find((c) => c.value === colour)?.hex ?? "#52525b";

/** The light colours: white on them is too faint to read. */
const LIGHT: readonly string[] = ["sky", "lime", "yellow", "orange"];

/** What is drawn on a colour (an icon, a tick): near black on a light one, white on the rest. */
export const streamInk = (colour: string | null | undefined): string =>
  LIGHT.includes(colour ?? "") ? "#18181b" : "#ffffff";

const DAYS = [
  ["mon", "Mon"],
  ["tue", "Tue"],
  ["wed", "Wed"],
  ["thu", "Thu"],
  ["fri", "Fri"],
  ["sat", "Sat"],
  ["sun", "Sun"],
] as const;

/** "Mon, Wed and Fri": a time's weekdays in the week's order. */
export function daysLine(weekdays: readonly string[]): string {
  const on = DAYS.filter(([key]) => weekdays.includes(key)).map(([, short]) => short);
  if (on.length <= 1) return on[0] ?? "";
  return `${on.slice(0, -1).join(", ")} and ${on.at(-1)}`;
}

/** "6:00 am" from "06:00". */
export function clockLine(time: string | null): string {
  if (!time) return "";
  const [h = Number.NaN, m = 0] = time.split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
