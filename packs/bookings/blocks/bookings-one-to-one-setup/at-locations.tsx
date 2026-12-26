// What differs at a location while a one to one is being set up (stage 168, ADR 2280): typed beside
// the rest and saved with it. The host keeps the values, each under the record it belongs to (the
// service, or one of its other lengths). With one location nothing is drawn.
import type { BookingsHooks, ValueAt } from "@composable-os/pack-bookings/client";
import { type ReactNode, useState } from "react";
import { DifferentAt } from "../ui-different-at/different-at.tsx";
import { amountOf, type Draft } from "./draft.ts";

export type LocationHooks = Pick<
  BookingsHooks,
  "useLocationList" | "useValuesAt" | "useSaveValueAt"
>;

type Fields = "price" | "opensDays" | "closesMinutes" | "lateMinutes" | "notHere";
/** One rule's own values by location; a price is as typed. */
type Own = Record<string, ValueAt>;
/** By what it is of (`service`, or a length's key) and the field. */
export type AtDraft = Record<string, Own>;

const SERVICE = "bookings.service";
const LENGTH = "bookings.servicelength";
const keyOf = (whose: string, field: Fields) => `${whose} ${field}`;

/** The record a draft's values belong to. The first length is the service's own. */
function recordOf(draft: Draft, whose: string): { object: string; id: string } | null {
  if (whose === "service") return draft.serviceId ? { object: SERVICE, id: draft.serviceId } : null;
  const id = draft.lengths.find((l) => l.key === whose)?.id;
  return id ? { object: LENGTH, id } : null;
}

/** Whose price a length's is: the service's for the first, else its own. */
export const priceOf = (draft: Draft, key: string) =>
  draft.lengths[0]?.key === key ? "service" : key;

export function useDraftAt(bookings: LocationHooks, start: Draft) {
  const list = bookings.useLocationList();
  const read = bookings.useValuesAt();
  const save = bookings.useSaveValueAt();
  const [typed, setTyped] = useState<AtDraft>({});
  const [kept, setKept] = useState<AtDraft>({});
  const open = (list.data?.items ?? []).filter((l) => l.state === "open");

  const stored: AtDraft = {};
  for (const whose of ["service", ...start.lengths.slice(1).map((l) => l.key)]) {
    const record = recordOf(start, whose);
    for (const v of read.data?.items ?? []) {
      if (!record || !("object" in v.of)) continue;
      if (v.of.object !== record.object || v.of.id !== record.id) continue;
      const key = keyOf(whose, v.field as Fields);
      stored[key] = {
        ...stored[key],
        [v.location]: v.field === "price" ? String(v.value) : v.value,
      };
    }
  }
  const saved: AtDraft = { ...stored, ...kept };
  const now: AtDraft = { ...saved, ...typed };

  return {
    // Until what differs is read, "Same at every location" may be wrong: nothing is said.
    locations: open.length > 1 && read.data ? open : [],
    now,
    saved,
    of: (whose: string, field: Fields): Own => now[keyOf(whose, field)] ?? {},
    set: (whose: string, field: Fields, own: Own) =>
      setTyped((all) => ({ ...all, [keyOf(whose, field)]: own })),
    /** Whether a price typed for a location is not a number. */
    badPrice: Object.entries(now).some(
      ([key, own]) =>
        key.endsWith(" price") && Object.values(own).some((v) => amountOf(String(v)) === undefined),
    ),
    /** Saves what differs as `next` has it, for the draft as it was just saved. */
    async save(draft: Draft, next: AtDraft) {
      const done = { ...saved };
      for (const key of new Set([...Object.keys(saved), ...Object.keys(next)])) {
        const [whose, field] = key.split(" ") as [string, Fields];
        const of = recordOf(draft, whose);
        if (!of) continue;
        const was = saved[key] ?? {};
        const own: Own = {};
        for (const [location, value] of Object.entries(next[key] ?? {})) {
          // An empty price is the usual one.
          if (field !== "price" || String(value).trim()) own[location] = value;
        }
        for (const location of new Set([...Object.keys(was), ...Object.keys(own)])) {
          if (was[location] === own[location]) continue;
          const value = own[location];
          await save.mutateAsync({
            of,
            field,
            location,
            value:
              value === undefined
                ? null
                : field === "price"
                  ? (amountOf(String(value)) ?? null)
                  : value,
          });
        }
        done[key] = own;
      }
      setKept(done);
      setTyped({});
    },
  };
}

export type DraftAt = ReturnType<typeof useDraftAt>;

/** The line under one rule: where it differs, and the choice there. */
export function At<Value extends ValueAt>({
  at,
  whose,
  field,
  label,
  usual,
  onChange,
  children,
}: {
  at: DraftAt;
  whose: string;
  field: Fields;
  /** What it is, for a screen reader. */
  label: string;
  usual: Value;
  onChange: () => void;
  children: (there: { value: Value; set: (value: Value) => void; label: string }) => ReactNode;
}) {
  return (
    <DifferentAt<Value>
      locations={at.locations}
      value={at.of(whose, field) as Record<string, Value>}
      start={usual}
      label={label}
      onChange={(own) => {
        at.set(whose, field, own);
        onChange();
      }}
    >
      {children}
    </DifferentAt>
  );
}
