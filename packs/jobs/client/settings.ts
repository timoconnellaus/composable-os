// What Jobs' settings mean on a screen (stage 104 step 1): the kinds of business that order work,
// the legal limit on a deposit, and a type of work as a row of the price list. Plain functions
// over what the host answered, shared by the web and the phone. Nothing here decides whether a
// value is allowed: the host checks each setting, and a screen shows its refusal. The words a
// business has for its people and its accounts are not worked out here: they reach every screen
// one way (stage 104, "The words a business chooses").
import { ORDER_KINDS, STATES } from "../settings.ts";
import type { Pricing } from "../trades.ts";

export {
  DEPOSITS,
  depositLimit,
  FIRST_CONTACTS,
  ORDER_KINDS,
  OUT_OF_HOURS,
  STATES,
  VISIT_WINDOWS,
} from "../settings.ts";
export { type Pricing, TRADES, type Trade, tradeOf } from "../trades.ts";

/** A setting's value as core's extensionSettings answers it. */
export type SettingValue = string | number | boolean | null;

/** Jobs' settings as core's extensionSettings.list and update answer them. */
export interface JobsSettings {
  extension: string;
  label: string;
  settings: Record<
    string,
    {
      type: "text" | "number" | "boolean" | "select";
      label: string;
      description: string | null;
      required: boolean;
      default: SettingValue;
      min: number | null;
      max: number | null;
      options: { value: string; label: string }[] | null;
    }
  >;
  values: Record<string, SettingValue>;
  updatedAt: string | null;
}

type Values = Record<string, SettingValue | undefined>;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The kinds of business that order work from this one: none while it takes no ordered work. */
export function orderKinds(values: Values): string[] {
  if (values.ordersWork !== true) return [];
  return ORDER_KINDS.filter((k) => values[k.setting] === true).map((k) => k.kind);
}

/** The state's name: "New South Wales". */
export function stateName(state: unknown): string | null {
  return STATES.find((s) => s.value === state)?.label ?? null;
}

/** A type of work as the price list reads it. */
export interface WorkType {
  id: string;
  name: string;
  minutes: number | null;
  pricing: Pricing;
  doneBy: string | null;
}

/** A visit type record read as a type of work. */
export function workTypeOf(record: {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}): WorkType {
  const minutes = Number(record.values.defaultMinutes);
  const pricing = record.values.pricing;
  return {
    id: record.id,
    name: String(record.values.name ?? record.title ?? ""),
    minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
    pricing: pricing === "fixed" || pricing === "quote" ? pricing : "callout",
    doneBy: str(record.values.doneBy) || null,
  };
}

/** A length as the price list says it: "45 min", "1 h", "1 h 30 min", "1 day". */
export function lengthWords(minutes: number | null): string {
  if (!minutes) return "";
  if (minutes % 480 === 0) return minutes === 480 ? "1 day" : `${minutes / 480} days`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
