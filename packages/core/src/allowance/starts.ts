// When a holder's days begin (stage 182, ADR 2420). A pass may start the day it is bought, at the
// first booking, at the first visit, or when staff say. Until it has, its `from` is empty and its
// `until` is the last moment it can start; starting it writes both, as whole local days: the first
// one counts, and it ends with the last one, whatever the clocks do between. An end is kept as a
// day's last moment, never the midnight after it, so every list and email that says a date says that
// day.
import type { AllowanceDefinition } from "../fields/types.ts";
import { localDay } from "../time/local.ts";
import type { AllowanceRefusalReason } from "./reasons.ts";

type HolderDefinition = Extract<AllowanceDefinition, { kind: "holder" }>;

/** A holder whose days have not begun: what begins them, how many, and what it has paid for. */
export interface Waiting {
  mode: "booking" | "visit" | "staff";
  days: number;
  /** The first and last times of what it already pays for (`visit`: booked, not come yet). */
  first: string | null;
  last: string | null;
}

/** How a holder starts, when its days have not begun; null for every other. */
export function waitingOf(
  def: HolderDefinition,
  values: Record<string, unknown>,
): Pick<Waiting, "mode" | "days"> | null {
  if (!def.starts || !def.from || !def.until || values[def.from]) return null;
  const mode = values[def.starts.on];
  const days = Math.trunc(Number(values[def.starts.days]));
  if (mode !== "booking" && mode !== "visit" && mode !== "staff") return null;
  return Number.isFinite(days) && days > 0 ? { mode, days } : null;
}

/** The last moment before a midnight: how the end of a day is kept. */
export const lastMoment = (midnight: string | number): string =>
  new Date(new Date(midnight).getTime() - 1).toISOString();

/** `days` whole local days in a row from the one `at` falls on, first moment to last. */
export function daysFrom(at: string, days: number, zone: string): { from: string; until: string } {
  return { from: localDay(at, zone).from, until: lastMoment(localDay(at, zone, days).from) };
}

/** Why something at `at` cannot be paid by a holder still waiting to start, or null. */
export function waitingStops(
  waiting: Waiting,
  startBy: string | null,
  at: string,
  now: string,
  zone: string,
): AllowanceRefusalReason | null {
  if (startBy && now >= startBy) return "ended";
  if (waiting.mode === "staff") return "not_started";
  if (waiting.mode === "booking") {
    return at >= daysFrom(now, waiting.days, zone).until ? "past_days" : null;
  }
  // Its days begin at the earliest of what it pays for: the rest must fall within them.
  const first = waiting.first && waiting.first < at ? waiting.first : at;
  const last = waiting.last && waiting.last > at ? waiting.last : at;
  if (startBy && at >= startBy) return "ended";
  return last >= daysFrom(first, waiting.days, zone).until ? "past_days" : null;
}
