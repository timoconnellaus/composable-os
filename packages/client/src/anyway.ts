// "Book anyway" on a screen (stage 144, ADR 2041): the host refuses with one rule at a time, and a
// person on the staff passes only the rules they were shown. A second rule in the way is shown in
// its turn, then both are named, with the reason they gave.

export type AnywayRule = "ages" | "birth_date_needed" | "person_on_hold" | "person_limited";

/** What a call carries to go past the rules staff were shown (`anywaySchema` in the SDK). */
export interface AnywayCall {
  rules: AnywayRule[];
  reason?: string;
}

/** The next call: the rules shown before (`tried`, the call just refused) and the one shown now. */
export function passAlso(
  tried: AnywayCall | undefined,
  rule: AnywayRule,
  reason: string,
): AnywayCall {
  return {
    rules: [...new Set([...(tried?.rules ?? []), rule])],
    ...(reason ? { reason } : {}),
  };
}

/** Whether going past needs a reason: on hold, or outside what they can book (ADR 2060). */
export function anywayNeedsReason(tried: AnywayCall | undefined, rule: AnywayRule): boolean {
  return [...(tried?.rules ?? []), rule].some(
    (one) => one === "person_on_hold" || one === "person_limited",
  );
}
