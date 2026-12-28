// How long ago something was done, the way it is said. The day itself shows under the pointer.
const DAY = 86_400_000;
// The day this drawing is set on, so its made-up history doesn't age.
const TODAY = Date.parse("2026-12-28");

const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/** "2 days ago", "1 week ago", "4 months ago". `day` is like 2026-12-21. */
export function ago(day: string): string {
  const days = Math.round((TODAY - Date.parse(day)) / DAY);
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

/** On a closed card, whose arrow covers it: it lies above that to show its date, and still opens it. */
export function WhenOnCard({ day }: { day: string }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      data-opens-card=""
      title={dateOf(day)}
      className="relative z-10 cursor-[inherit]"
      onClick={(e) =>
        e.currentTarget
          .closest("header")
          ?.querySelector<HTMLElement>('[data-opens-card][aria-expanded="false"]')
          ?.click()
      }
    >
      <span className="sr-only">Last time, </span>
      {ago(day)}
    </button>
  );
}
