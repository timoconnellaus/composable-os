// The option picker's model (UI rules U4 and U5): when a list of options is shown whole and when
// it is searched, which options a search matches, and what typing a new one would do. Pure, so it
// is tested without a browser. Values are made as the host makes them (fieldOptions.add).
import { optionLabel, optionValue } from "@composable-os/core/client";

export { optionValue };

export interface PickerOption {
  value: string;
  label: string;
  color?: string;
}

/** Up to this many options are shown whole; more are searched (U5). */
export const SHOW_ALL_UP_TO = 7;

/** The longest option label the host keeps. */
export const MAX_OPTION_LABEL = 100;

export function pickerLayout(count: number): "all" | "search" {
  return count > SHOW_ALL_UP_TO ? "search" : "all";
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

/** What typing `query` in a picker that can add would do. */
export type AddState =
  | { kind: "none" }
  | { kind: "add"; option: { value: string; label: string } }
  /** An option already has that value or label (another spelling of it): pick that one. */
  | { kind: "taken"; option: PickerOption }
  | { kind: "tooLong" };

export function addState(options: readonly PickerOption[], query: string): AddState {
  const label = optionLabel(query);
  if (!label) return { kind: "none" };
  if (label.length > MAX_OPTION_LABEL) return { kind: "tooLong" };
  const value = optionValue(label);
  if (!value || value.length > MAX_OPTION_LABEL) return { kind: "tooLong" };
  const taken = options.find(
    (o) => o.value === value || fold(o.label) === fold(label) || fold(o.value) === fold(label),
  );
  return taken ? { kind: "taken", option: taken } : { kind: "add", option: { value, label } };
}

/** The option typing `query` would add, or null (nothing typed, too long, or already there). */
export function optionToAdd(
  options: readonly PickerOption[],
  query: string,
): { value: string; label: string } | null {
  const state = addState(options, query);
  return state.kind === "add" ? state.option : null;
}

/** A multi-select's value after `value` is picked: on if it was off, off if it was on. */
export function toggled(selected: readonly string[], value: string): string[] | null {
  const next = selected.includes(value)
    ? selected.filter((v) => v !== value)
    : [...selected, value];
  return next.length ? next : null;
}

/** Chosen values the options no longer list (an option removed since): still shown, removable. */
export function legacyValues(
  options: readonly PickerOption[],
  chosen: readonly string[],
): readonly string[] {
  return chosen.filter((v) => !options.some((o) => o.value === v));
}

/** The objects as `schema.objects` answers them, as far as a field's choices go. */
interface SchemaChoices {
  objects: {
    name: string;
    fields: { name: string; options?: Record<string, unknown> | null }[];
  }[];
}

/**
 * The schema with an option an admin just added put among its field's choices, so a record shows
 * the option by its label at once, not by its value until the schema is read again. An option
 * already there is left as it is.
 */
export function withAddedChoice<T extends SchemaChoices>(
  schema: T,
  object: string,
  field: string,
  option: PickerOption,
): T {
  return {
    ...schema,
    objects: schema.objects.map((o) =>
      o.name !== object
        ? o
        : {
            ...o,
            fields: o.fields.map((f) => {
              if (f.name !== field) return f;
              const choices = (f.options?.choices as PickerOption[] | undefined) ?? [];
              if (choices.some((c) => c.value === option.value)) return f;
              return { ...f, options: { ...f.options, choices: [...choices, option] } };
            }),
          },
    ),
  };
}
