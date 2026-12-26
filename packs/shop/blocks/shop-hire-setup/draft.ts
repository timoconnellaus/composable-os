// A thing to hire as it is being typed, and what is saved of it. Pure: the host checks it all again.
import type { HireRow, SaveHire } from "@composable-os/pack-shop/client";

export interface DraftUnit {
  /** What the row is drawn by: a new one has no id of its own yet. */
  key: string;
  id?: string;
  name: string;
  size: string;
  location: string;
}

export interface HireDraft {
  name: string;
  description: string;
  numbered: boolean;
  /** How many there are at each location, by its id; "" is anywhere. As typed. */
  counts: Record<string, string>;
  units: DraftUnit[];
  length: string;
  lengthUnit: HireRow["lengthUnit"];
  price: string;
  weekPrice: string;
  monthPrice: string;
  memberPrice: string;
  memberPlans: string[];
  notBack: string;
  open: boolean;
}

const typed = (value: number | null) => (value === null ? "" : String(value));

export function draftOf(hire: HireRow | null, kind: HireRow["kind"]): HireDraft {
  const piles = hire?.units.filter((u) => u.shared) ?? [];
  const numbered = hire?.units.filter((u) => !u.shared) ?? [];
  return {
    name: hire?.name ?? "",
    description: hire?.description ?? "",
    numbered: hire ? numbered.length > 0 || !piles.length : kind === "locker",
    counts: Object.fromEntries(piles.map((p) => [p.location ?? "", String(p.most)])),
    units: numbered.map((u) => ({
      key: u.id,
      id: u.id,
      name: u.name,
      size: u.size ?? "",
      location: u.location ?? "",
    })),
    length: String(hire?.length ?? 1),
    lengthUnit: hire?.lengthUnit ?? "visit",
    price: typed(hire?.price ?? null),
    weekPrice: typed(hire?.weekPrice ?? null),
    monthPrice: typed(hire?.monthPrice ?? null),
    memberPrice: typed(hire?.memberPrice ?? null),
    memberPlans: hire?.memberPlans ?? [],
    notBack: typed(hire?.notBack ?? null),
    open: hire?.open ?? false,
  };
}

/** "Locker 12" after "Locker 11"; the thing's own name and 1 when there is none before it. */
export function nextNames(units: readonly DraftUnit[], name: string, count: number): string[] {
  const last = units.at(-1)?.name.match(/^(.*?)(\d+)\s*$/);
  const [stem, from] = last
    ? [last[1] as string, Number(last[2])]
    : [`${name.trim().replace(/s$/i, "")} `, units.length];
  return Array.from({ length: count }, (_, i) => `${stem}${from + i + 1}`.trim());
}

/** A price as it is typed: null when left empty, undefined when it is no price. */
export function priceOf(text: string): number | null | undefined {
  const value = text.trim();
  if (!value) return null;
  return /^\d{1,6}([.]\d{1,3})?$/.test(value) ? Number(value) : undefined;
}

export type DraftProblem = "name" | "price" | "needPrice" | "count";

export function savedOf(
  draft: HireDraft,
  { id, kind, places }: { id: string | undefined; kind: HireRow["kind"]; places: { id: string }[] },
): SaveHire | DraftProblem {
  const name = draft.name.trim();
  if (!name) return "name";
  const price = priceOf(draft.price);
  const weekPrice = priceOf(draft.weekPrice);
  const monthPrice = priceOf(draft.monthPrice);
  const memberPrice = priceOf(draft.memberPrice);
  const notBack = priceOf(draft.notBack);
  if (
    price === undefined ||
    weekPrice === undefined ||
    monthPrice === undefined ||
    memberPrice === undefined ||
    notBack === undefined
  ) {
    return "price";
  }
  // Gear with no price is free for the visit; a locker with none at all can't be had.
  if (kind === "locker" && price === null && weekPrice === null && monthPrice === null) {
    return "needPrice";
  }
  const length = Number(draft.length);
  const at = places.length > 1 ? places.map((p) => p.id) : [""];
  // A pile kept for any location stays one until its number is moved to a location.
  const piles = [...new Set([...at, ...Object.keys(draft.counts)])];
  const counts = piles.map((location) => ({
    location: location || null,
    count: Number(draft.counts[location]?.trim() || 0),
  }));
  const units = draft.units.filter((u) => u.name.trim());
  if (
    draft.numbered ? !units.length : counts.some((c) => !Number.isInteger(c.count) || c.count < 0)
  )
    return "count";
  if (!draft.numbered && counts.every((c) => c.count === 0)) return "count";
  return {
    ...(id ? { id } : {}),
    name,
    description: draft.description.trim() || null,
    kind,
    length: draft.lengthUnit === "visit" || !Number.isInteger(length) || length < 1 ? 1 : length,
    lengthUnit: draft.lengthUnit,
    price: price ?? (weekPrice === null && monthPrice === null ? 0 : null),
    weekPrice,
    monthPrice,
    memberPrice,
    memberPlans: memberPrice === null ? [] : draft.memberPlans,
    notBack,
    open: draft.open,
    ...(draft.numbered
      ? {
          units: units.map((u) => ({
            ...(u.id ? { id: u.id } : {}),
            name: u.name.trim(),
            size: u.size.trim() || null,
            location: u.location || null,
          })),
        }
      : { counts }),
  };
}
