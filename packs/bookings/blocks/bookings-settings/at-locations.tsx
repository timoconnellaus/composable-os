// "Different at a location" under a rule's sentence (stage 168, ADR 2280): the same choices, for
// one location. Saved as they are picked, like the rules themselves. The host keeps the values and
// reads them wherever the rule is asked; with one location nothing is drawn or read.
import {
  type BookingsHooks,
  numberOf,
  type ValueAt,
  type ValuesOf,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { DifferentAt } from "../ui-different-at/different-at.tsx";
import type { NumberRule } from "./rule-lines.tsx";

export type LocationHooks = Pick<
  BookingsHooks,
  "useLocationList" | "useValuesAt" | "useSaveValueAt"
>;

type Own = Record<string, number | null>;

/** What differs, of one owner's rules, and the saving of it. */
export interface AtLocations {
  locations: readonly { id: string; name: string }[];
  /** Each location's own number for a rule, by location. */
  own: (rule: string) => Record<string, number>;
  /** Saves one location's own number; null goes back to the usual one. */
  save: (rule: string, location: string, value: number | null) => void;
  error: unknown;
}

const key = (rule: string, location: string) => `${rule} ${location}`;

export function useAtLocations(bookings: LocationHooks, of: ValuesOf): AtLocations {
  const list = bookings.useLocationList();
  const values = bookings.useValuesAt(of);
  const save = bookings.useSaveValueAt();
  // What was picked here and not read again yet.
  const [picked, setPicked] = useState<Record<string, ValueAt | null>>({});
  const open = (list.data?.items ?? []).filter((l) => l.state === "open");
  // Until what differs is read, "Same at every location" may be wrong: nothing is said.
  const locations = open.length > 1 && values.data ? open : [];
  return {
    locations,
    own(rule) {
      const out: Record<string, number> = {};
      for (const { id } of locations) {
        const read = values.data?.items.find((v) => v.field === rule && v.location === id)?.value;
        const now = key(rule, id) in picked ? picked[key(rule, id)] : read;
        const n = numberOf(now);
        if (n !== null) out[id] = n;
      }
      return out;
    },
    save(rule, location, value) {
      void save
        .mutateAsync({ of, field: rule, location, value })
        .then(() => setPicked((all) => ({ ...all, [key(rule, location)]: value })))
        // Said above the rules (`error`); the sentence keeps what is saved.
        .catch(() => undefined);
    },
    error: save.error,
  };
}

/**
 * The line under one sentence. `usual` is what the sentence's rules hold, by name; `children` draws
 * the choices for one location, given a rule for each name.
 */
export function RulesAt<Name extends string>({
  at,
  label,
  usual,
  children,
}: {
  at: AtLocations;
  /** What it is, for a screen reader: "Booking opens". */
  label: string;
  usual: Readonly<Record<Name, number | null>>;
  children: (rules: Record<Name, NumberRule>, label: string) => ReactNode;
}) {
  // Added on this visit and not changed yet: shown, with nothing of its own to save.
  const [added, setAdded] = useState<readonly string[]>([]);
  const names = Object.keys(usual) as Name[];
  const own = new Map(names.map((name) => [name, at.own(name)]));
  const value: Record<string, Own> = {};
  for (const { id } of at.locations) {
    if (!added.includes(id) && !names.some((name) => id in (own.get(name) ?? {}))) continue;
    value[id] = Object.fromEntries(names.map((name) => [name, own.get(name)?.[id] ?? usual[name]]));
  }
  return (
    <DifferentAt<Own>
      className="mb-1.5"
      locations={at.locations}
      value={value}
      start={usual}
      label={label}
      onChange={(next) => {
        for (const id of Object.keys(value)) {
          if (id in next) continue;
          for (const name of names) if (id in (own.get(name) ?? {})) at.save(name, id, null);
        }
        setAdded(Object.keys(next));
      }}
    >
      {({ value: here, label: named }) => {
        const id = Object.keys(value).find((l) => value[l] === here) ?? "";
        const rules = Object.fromEntries(
          names.map((name): [Name, NumberRule] => [
            name,
            {
              value: here[name] ?? null,
              // Nothing chosen there yet, and nothing usual to start from.
              ...((here[name] ?? null) === null ? { none: t("gym.classSettings.asUsual") } : {}),
              onPick: (picked) => {
                setAdded((all) => [...new Set([...all, id])]);
                at.save(name, id, picked);
              },
            },
          ]),
        ) as Record<Name, NumberRule>;
        return children(rules, named);
      }}
    </DifferentAt>
  );
}
