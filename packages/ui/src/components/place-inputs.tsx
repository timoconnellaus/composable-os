import { FieldError } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SearchSelect, type SearchSelectOption } from "@composable-os/ui/components/search-select";
import {
  browserTimeZones,
  countryName,
  countryOfZone,
  zoneCity,
  zoneOffset,
} from "@composable-os/ui/lib/places";
import * as React from "react";

// Ours: where something is, picked rather than typed (ADR 0023, amended 2026-12-01; UI rules U5,
// U19, U22). A time zone and a country are searched by name, the business's own first; a state is
// picked from its country's list where the host knows one; a postcode is typed, with the number
// pad on a phone where the country's are digits, and a line saying what is wrong. The rules (which
// codes, which formats) are the host's and come in as props, so these parts only mirror them. A
// value from before the field had a list is shown as it is, with a line asking for a proper one.

/** A time zone's option: its place, its country and its offset now. */
function zoneOption(zone: string, at: Date): SearchSelectOption {
  const country = countryOfZone(zone);
  const name = country ? countryName(country) : "";
  const offset = zoneOffset(zone, at);
  return {
    value: zone,
    label: zone === "UTC" ? "UTC" : zoneCity(zone),
    detail: [name, offset].filter(Boolean).join(" · "),
    keywords: `${zone} ${country ?? ""}`,
  };
}

function TimeZonePicker({
  id,
  label = "Time zone",
  value,
  onValueChange,
  businessZone,
  allowEmpty = false,
  emptyLabel,
  zones,
  invalid = false,
  disabled,
}: {
  id?: string | undefined;
  label?: string;
  value: string | null;
  onValueChange: (zone: string | null) => void;
  /** Something is wrong with it that the form says in its own line (a required zone left empty). */
  invalid?: boolean;
  /** The business's own zone: listed first, and what an empty field means. */
  businessZone?: string | null | undefined;
  /** The field may be left empty, meaning the business's zone unless `emptyLabel` says else. */
  allowEmpty?: boolean;
  /** What an empty field means where it is not the business's zone: "Not known". */
  emptyLabel?: string | undefined;
  /** The zones to pick from; the browser's own list by default. */
  zones?: readonly string[] | undefined;
  disabled?: boolean | undefined;
}) {
  const options = React.useMemo(() => {
    const at = new Date();
    const all = zones ?? browserTimeZones(businessZone ? [businessZone] : []);
    const list = all.includes("UTC") ? all : [...all, "UTC"];
    return list
      .map((zone) => zoneOption(zone, at))
      .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
  }, [zones, businessZone]);
  const unknown = value !== null && value !== "" && !options.some((o) => o.value === value);
  const same =
    emptyLabel ?? (businessZone ? `Same as the business: ${businessZone}` : "Same as the business");
  return (
    <div data-slot="time-zone-picker" className="grid gap-1.5">
      <SearchSelect
        id={id}
        label={label}
        options={options}
        value={value || null}
        onValueChange={onValueChange}
        pinned={businessZone ? [businessZone] : []}
        pinnedLabel="The business's"
        placeholder={allowEmpty ? same : "Pick a time zone"}
        allowEmpty={allowEmpty}
        emptyLabel={same}
        invalid={unknown || invalid}
        disabled={disabled}
      />
      {unknown ? (
        <FieldError>“{value}” is not a time zone on the list. Pick the one it is in.</FieldError>
      ) : null}
    </div>
  );
}

function CountryPicker({
  id,
  label = "Country",
  countries,
  value,
  onValueChange,
  businessCountry,
  allowEmpty = false,
  emptyLabel,
  disabled,
}: {
  id?: string | undefined;
  label?: string;
  /** The ISO 3166-1 alpha-2 codes the host takes (`COUNTRY_CODES` in `@composable-os/core`). */
  countries: readonly string[];
  /** The code picked (`AU`), or null. */
  value: string | null;
  onValueChange: (code: string | null) => void;
  /** The business's country: listed first. */
  businessCountry?: string | null | undefined;
  allowEmpty?: boolean;
  /** What an empty field means: "Same as the business: Australia". */
  emptyLabel?: string | undefined;
  disabled?: boolean | undefined;
}) {
  const options = React.useMemo(
    () =>
      countries
        .map((code) => ({ value: code, label: countryName(code), keywords: code }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [countries],
  );
  const unknown = value !== null && value !== "" && !countries.includes(value);
  // A name typed before the field had a list ("Australia", "au"): the country it names.
  const named = unknown
    ? options.find(
        (o) =>
          o.value === value.trim().toUpperCase() ||
          o.label.toLowerCase() === value.trim().toLowerCase(),
      )
    : undefined;
  return (
    <div data-slot="country-picker" className="grid gap-1.5">
      <SearchSelect
        id={id}
        label={label}
        options={options}
        value={value || null}
        onValueChange={onValueChange}
        pinned={businessCountry ? [businessCountry] : []}
        pinnedLabel="The business's"
        placeholder={allowEmpty ? (emptyLabel ?? "None") : "Pick a country"}
        allowEmpty={allowEmpty}
        emptyLabel={emptyLabel ?? "None"}
        invalid={unknown}
        disabled={disabled}
      />
      {unknown ? (
        <FieldError>
          “{value}” was typed, not picked.{" "}
          {named ? `Pick ${named.label} from the list to keep it.` : "Pick the country it is."}
        </FieldError>
      ) : null}
    </div>
  );
}

function RegionInput({
  id,
  label = "State or region",
  country,
  regions,
  value,
  onValueChange,
  disabled,
}: {
  id?: string | undefined;
  label?: string;
  /** The country it is a region of (ISO code), or null while none is picked. */
  country: string | null;
  /** The country's regions the host takes, by code with their names (`regionNamesOf` in
   * `@composable-os/core`), or null where a region is free text. */
  regions: Readonly<Record<string, string>> | null;
  value: string | null;
  onValueChange: (region: string | null) => void;
  disabled?: boolean | undefined;
}) {
  const options = React.useMemo(
    () =>
      Object.entries(regions ?? {})
        .map(([code, name]) => ({ value: code, label: name, keywords: code }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [regions],
  );
  if (!regions) {
    return (
      <Input
        id={id}
        aria-label={label}
        autoComplete="address-level1"
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onValueChange(e.target.value === "" ? null : e.target.value)}
      />
    );
  }
  const unknown = value !== null && value !== "" && !Object.hasOwn(regions, value);
  const named = unknown
    ? options.find(
        (o) =>
          o.value === value.trim().toUpperCase() ||
          o.label.toLowerCase() === value.trim().toLowerCase(),
      )
    : undefined;
  return (
    <div data-slot="region-input" className="grid gap-1.5">
      <SearchSelect
        id={id}
        label={label}
        options={options}
        value={value || null}
        onValueChange={onValueChange}
        placeholder="None"
        allowEmpty
        invalid={unknown}
        disabled={disabled}
      />
      {unknown ? (
        <FieldError>
          {named
            ? `“${value}” was typed, not picked. Pick ${named.label} from the list to keep it.`
            : `“${value}” is not one of ${country ? countryName(country) : "the country"}'s. Pick one.`}
        </FieldError>
      ) : null}
    </div>
  );
}

function PostcodeInput({
  id,
  label,
  value,
  onValueChange,
  digits = false,
  example,
  problem,
  disabled,
}: {
  id?: string | undefined;
  /** Its name for a screen reader, where no FieldLabel names it: "Address 1 postcode". */
  label?: string | undefined;
  value: string | null;
  onValueChange: (postcode: string | null) => void;
  /** The country's postcodes are only digits: a phone shows its number pad. */
  digits?: boolean;
  /** One of the country's, shown greyed while it is empty: "2000". */
  example?: string | undefined;
  /** What is wrong with it, in words (`postcodeProblem` in `@composable-os/core`), or null. */
  problem?: string | null | undefined;
  disabled?: boolean | undefined;
}) {
  return (
    <div data-slot="postcode-input" className="grid gap-1.5">
      <Input
        id={id}
        aria-label={label}
        autoComplete="postal-code"
        inputMode={digits ? "numeric" : "text"}
        maxLength={20}
        placeholder={example}
        aria-invalid={problem ? true : undefined}
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onValueChange(e.target.value === "" ? null : e.target.value)}
      />
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}

export { CountryPicker, PostcodeInput, RegionInput, TimeZonePicker };
