// How closely the class plan is looked at: months, weeks or days across. A bar means the same at each, and is only wider.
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

/** Where a column starts that has this date. */
export const startOf = (zoom: Zoom, date: string, phone: boolean) =>
  zoom === "months" ? monthOf(date) : zoom === "weeks" || !phone ? mondayOf(date) : date;

/** Around today, with a little of what came before. */
export const aroundToday = (zoom: Zoom, phone: boolean) =>
  zoom === "weeks" && !phone ? addDays(THIS_WEEK, -7) : startOf(zoom, TODAY, phone);

export const stepOf = (zoom: Zoom, phone: boolean) =>
  phone ? ACROSS[zoom].phoneStep : ACROSS[zoom].step;

export interface Shown {
  zoom: Zoom;
  from: string;
  until: string;
  /** In days. */
  total: number;
  /** Where each column starts. */
  columns: string[];
}
export function shownFrom(zoom: Zoom, from: string, phone: boolean): Shown {
  const n = phone ? ACROSS[zoom].phone : ACROSS[zoom].wide;
  const columns = Array.from({ length: n }, (_, i) => later(zoom, from, i));
  const until = later(zoom, from, n);
  return { zoom, from, until, total: daysBetween(from, until), columns };
}
