// How closely the class plan is looked at: months, weeks or days across, and which of them are drawn while it scrolls.
import { addDays, mondayOf } from "../model.ts";
import { daysBetween, THIS_WEEK } from "./class-plan.ts";
import { TODAY } from "./when.ts";

export type Zoom = "months" | "weeks" | "days";
export const ZOOMS: { id: Zoom; name: string }[] = [
  { id: "months", name: "Months" },
  { id: "weeks", name: "Weeks" },
  { id: "days", name: "Days" },
];

/** How many are across, and how many one press of an arrow goes. */
const ACROSS = {
  months: { wide: 6, phone: 3, step: 3, phoneStep: 2 },
  weeks: { wide: 9, phone: 4, step: 4, phoneStep: 3 },
  days: { wide: 7, phone: 3, step: 7, phoneStep: 3 },
};

const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
function addMonths(month: string, n: number): string {
  const d = new Date(month);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
export const later = (zoom: Zoom, date: string, n: number) =>
  zoom === "months" ? addMonths(date, n) : addDays(date, zoom === "weeks" ? 7 * n : n);

/** Where the column starts that has this date. */
export const columnOf = (zoom: Zoom, date: string) =>
  zoom === "months" ? monthOf(date) : zoom === "weeks" ? mondayOf(date) : date;
/** Where to start looking to see this date. Days start on a Monday where a week fits. */
export const startOf = (zoom: Zoom, date: string, phone: boolean) =>
  zoom === "days" && !phone ? mondayOf(date) : columnOf(zoom, date);

/** Around today, with a little of what came before. */
export const aroundToday = (zoom: Zoom, phone: boolean) =>
  zoom === "weeks" && !phone ? addDays(THIS_WEEK, -7) : startOf(zoom, TODAY, phone);

export const stepOf = (zoom: Zoom, phone: boolean) =>
  phone ? ACROSS[zoom].phoneStep : ACROSS[zoom].step;

const YEARS = 5;
/** As far as it scrolls, either way. */
export const FIRST = addDays(THIS_WEEK, -364 * YEARS);
export const DAYS_IN_ALL = 2 * 364 * YEARS;

/** How many days fit across the screen. */
export const daysAcross = (zoom: Zoom, phone: boolean) =>
  (phone ? ACROSS[zoom].phone : ACROSS[zoom].wide) *
  { months: 365.25 / 12, weeks: 7, days: 1 }[zoom];

/** What is drawn: the screen, and one more on each side of it. */
export interface Shown {
  zoom: Zoom;
  from: string;
  until: string;
  /** In days. */
  total: number;
  /** Where each column starts. */
  columns: string[];
  /** The first column on the screen, and how many days fit on it. */
  seen: string;
  across: number;
}
export function shownAround(zoom: Zoom, seen: string, phone: boolean): Shown {
  const n = phone ? ACROSS[zoom].phone : ACROSS[zoom].wide;
  const from = later(zoom, seen, -n);
  const columns = Array.from({ length: 3 * n + 1 }, (_, i) => later(zoom, from, i));
  const until = later(zoom, from, 3 * n + 1);
  return {
    ...{ zoom, from, until, columns, seen },
    total: daysBetween(from, until),
    across: daysAcross(zoom, phone),
  };
}
