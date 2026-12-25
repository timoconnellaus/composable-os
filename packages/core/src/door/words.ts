// When something starts, as a person at a door reads it (stage 169).
import { addDays, dateIn, formatClock, formatDay } from "@composable-os/sdk/display";

/** "from 6:00 am", "from 6:00 am tomorrow", "from 6:00 am on Monday", "from Fri 26 Mar". */
export function fromWords(at: string, now: string, zone: string): string {
  const date = dateIn(at, zone);
  const today = dateIn(now, zone);
  const clock = formatClock(at, zone);
  if (date === today) return `from ${clock}`;
  if (date === addDays(today, 1)) return `from ${clock} tomorrow`;
  if (date < addDays(today, 7)) {
    const day = formatDay(date, { weekday: "long", month: false, year: false }).split(" ")[0];
    return `from ${clock} on ${day}`;
  }
  return `from ${formatDay(date, { weekday: "short", year: false })}`;
}
