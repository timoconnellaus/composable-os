// How long ago something was done, the way it is said. The day itself shows under the pointer.
const DAY = 86_400_000;
// The day this drawing is set on, so its made-up history doesn't age.
export const TODAY = "2026-12-28";

const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/** "2 days ago", "1 week ago", "4 months ago". `day` is like 2026-12-21. */
export function ago(day: string): string {
  const days = Math.round((Date.parse(TODAY) - Date.parse(day)) / DAY);
  if (days < 1) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return some(days, "day");
  if (days < 60) return some(Math.round(days / 7), "week");
  if (days < 365) return some(Math.round(days / 30.4), "month");
  return some(Math.floor(days / 365), "year");
}

export const dateOf = (day: string) =>
  new Date(day).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const shortDate = (day: string) =>
  new Date(day).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
