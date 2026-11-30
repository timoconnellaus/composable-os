// The option picker's model (UI rules U4 and U5): when a list of options is shown whole and when
// it is searched, which options a search matches, and the option an admin's typing would add.
// Pure, so it is tested without a browser.

export interface PickerOption {
  value: string;
  label: string;
  color?: string;
}

/** Up to this many options are shown whole; more are searched (U5). */
export const SHOW_ALL_UP_TO = 7;

export function pickerLayout(count: number): "all" | "search" {
  return count > SHOW_ALL_UP_TO ? "search" : "all";
}

/** The stored value of an option named `label`, as Settings → Extensions makes it. */
export function optionValue(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const fold = (text: string) => text.trim().toLocaleLowerCase();

/** The options whose label (or value) contains the search, in their order. */
export function matchOptions(
  options: readonly PickerOption[],
  query: string,
): readonly PickerOption[] {
  const q = fold(query);
  if (!q) return options;
  return options.filter((o) => fold(o.label).includes(q) || fold(o.value).includes(q));
}

/**
 * The option typing `query` would add, or null: nothing typed, or an option already has that
 * label or value (picking it is the answer then, not a second one).
 */
export function optionToAdd(
  options: readonly PickerOption[],
  query: string,
): { value: string; label: string } | null {
  const label = query.trim().replace(/\s+/g, " ");
  if (!label || label.length > 100) return null;
  const value =
    optionValue(label) || `option_${Array.from(label, (c) => c.codePointAt(0)).join("_")}`;
  if (value.length > 100) return null;
  const taken = options.some(
    (o) => o.value === value || fold(o.label) === fold(label) || fold(o.value) === fold(label),
  );
  return taken ? null : { value, label };
}

/** A multi-select's value after `value` is picked: on if it was off, off if it was on. */
export function toggled(selected: readonly string[], value: string): string[] | null {
  const next = selected.includes(value)
    ? selected.filter((v) => v !== value)
    : [...selected, value];
  return next.length ? next : null;
}
