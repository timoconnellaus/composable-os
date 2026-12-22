import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  OPTIONAL,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
} from "@composable-os/ui/components/place-inputs";
import { COUNTRIES_WITH_ZONES } from "@composable-os/ui/lib/places";
import { cn } from "@composable-os/ui/lib/utils";
import * as React from "react";

// Ours: the one address field (ADR 1690). Wherever a person types a street address, this is what
// they type it in: the first line suggests addresses as it is typed (the host's lookup, asked
// through `lookup`), and picking one fills the rest. Every part stays on the page and can be typed
// or corrected by hand, so an address the lookup does not know, a host with no lookup, and a
// lookup that is down or over its limit all work the same way: the list is not shown.
//
// The value is the one shape an address is stored in (`AddressValue`), a part left out being "".
// The rules (which countries, a country's states, its postcodes) are the host's and come in as
// `rules`, as they do for the place inputs. It follows the form rule (ADR 1317): `need` says
// whether an address is required; the words for a missed part are its own.

/** An address as every address field reads and writes it; a part not given is "". */
interface AddressValue {
  line1: string;
  line2: string;
  city: string;
  /** The region's code where the host has the country's list (`NSW`), else its name. */
  region: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2 (`AU`), or "". */
  country: string;
}

const EMPTY_ADDRESS: AddressValue = Object.freeze({
  line1: "",
  line2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "",
});

/** The host's rules for places (`@composable-os/core`, fields/places.ts). */
interface AddressRules {
  /** The ISO codes an address here may be in. */
  countries: readonly string[];
  regionNamesOf(country: string | null | undefined): Readonly<Record<string, string>> | null;
  postcodeRuleOf(country: string | null | undefined): { digits: boolean; example: string } | null;
  postcodeProblem(country: string | null | undefined, postcode: string): string | null;
}

/**
 * The rules of a client app, which does not hold the host's: `countries` (every country when
 * none is given), with a state and a postcode typed as they are. The host checks them when the
 * address is sent.
 */
function openAddressRules(countries?: readonly string[]): AddressRules {
  return {
    countries: countries?.length ? countries : COUNTRIES_WITH_ZONES,
    regionNamesOf: () => null,
    postcodeRuleOf: () => null,
    postcodeProblem: () => null,
  };
}

interface AddressSuggestion {
  id: string;
  main: string;
  detail: string;
}

/** The host's lookup as a screen calls it: `address.suggest` and `address.pick`. */
interface AddressLookup {
  suggest(query: { input: string; session: string; countries?: string[] }): Promise<{
    status: string;
    suggestions: AddressSuggestion[];
    attribution: string | null;
  }>;
  pick(query: { id: string; session: string }): Promise<{
    status: string;
    address: { [K in keyof AddressValue]: string | null } | null;
  }>;
}

/**
 * The host's lookup over a client app's generated client (`api`), or undefined when the client
 * does not hold both operations: the address is then typed by hand.
 */
function addressLookupOf(api: {
  readonly operations: object;
  // biome-ignore lint/suspicious/noExplicitAny: any generated client fits; the two names are checked below.
  call: (name: any, input: any) => Promise<unknown>;
}): AddressLookup | undefined {
  if (!("address.suggest" in api.operations) || !("address.pick" in api.operations)) {
    return undefined;
  }
  return {
    suggest: (query) => api.call("address.suggest", query) as ReturnType<AddressLookup["suggest"]>,
    pick: (query) => api.call("address.pick", query) as ReturnType<AddressLookup["pick"]>,
  };
}

/** Characters typed before the lookup is asked, and how long typing rests first. */
const MIN_TYPED = 4;
const REST_MS = 350;
/** After the lookup says there were too many, it is left alone this long. */
const PAUSE_MS = 60_000;

/** A new session for one address: a version 4 UUID where the browser makes one. */
function newSession(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  let out = "";
  for (let i = 0; i < 32; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

/** What a country calls its regions: "State", "Province", or "Region" elsewhere. */
const regionLabel = (country: string) =>
  country === "AU" || country === "US" ? "State" : country === "CA" ? "Province" : "Region";

/** "Suburb" where an address has one, "Town or city" elsewhere. */
const cityLabel = (country: string) =>
  country === "AU" || country === "NZ" ? "Suburb" : "Town or city";

function AddressField({
  legend,
  value,
  onValueChange,
  rules,
  lookup,
  need,
  businessCountry,
  without = [],
  disabled,
  className,
}: {
  /**
   * Parts this address does not have where it is kept (a record with no second line): they are
   * not asked for. A second line a suggestion has then goes in front of the first.
   */
  without?: readonly Exclude<keyof AddressValue, "line1">[];
  /** What the address is, when the screen does not say so above it: "Where should we post it?" */
  legend?: string | undefined;
  value: AddressValue;
  onValueChange: (next: AddressValue) => void;
  rules: AddressRules;
  /** The host's lookup. Left out, every part is typed by hand. */
  lookup?: AddressLookup | undefined;
  /** `required`: a first line and a country must be given. `optional`: the legend says so. */
  need?: "required" | "optional" | undefined;
  /** The business's country: listed first, and where suggestions look while none is picked. */
  businessCountry?: string | null | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}) {
  const listId = React.useId();
  const [suggestions, setSuggestions] = React.useState<AddressSuggestion[]>([]);
  const [attribution, setAttribution] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const [said, setSaid] = React.useState("");
  // The lookup said this host has none: it is not asked again.
  const [off, setOff] = React.useState(false);
  const session = React.useRef<string | null>(null);
  const asked = React.useRef(0);
  const pausedUntil = React.useRef(0);
  // The first line as a pick wrote it: not looked up again.
  const picked = React.useRef<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = React.useRef(value);
  latest.current = value;

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      asked.current++;
    },
    [],
  );

  const looking = Boolean(lookup) && !off && !disabled;
  const required = need === "required";
  // With one part required, the others say they are not; an address that is optional as a whole
  // says so once, on its legend.
  const part = required ? ("optional" as const) : undefined;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function set(patch: Partial<AddressValue>) {
    onValueChange({ ...latest.current, ...patch });
  }

  function typed(line1: string) {
    set({ line1 });
    if (timer.current) clearTimeout(timer.current);
    const input = line1.trim();
    if (!lookup || !looking || input.length < MIN_TYPED || line1 === picked.current) {
      asked.current++;
      setSuggestions([]);
      close();
      return;
    }
    if (Date.now() < pausedUntil.current) return;
    timer.current = setTimeout(async () => {
      const mine = ++asked.current;
      session.current ??= newSession();
      const country = latest.current.country || businessCountry || "";
      let answer: Awaited<ReturnType<AddressLookup["suggest"]>> | null = null;
      try {
        answer = await lookup.suggest({
          input,
          session: session.current,
          ...(country ? { countries: [country] } : {}),
        });
      } catch {
        // The lookup could not be reached: the address is typed by hand.
      }
      if (mine !== asked.current) return;
      if (answer?.status === "off") setOff(true);
      if (answer?.status === "limited") pausedUntil.current = Date.now() + PAUSE_MS;
      const found = answer?.status === "ok" ? answer.suggestions : [];
      setSuggestions(found);
      setAttribution(answer?.attribution ?? null);
      setActive(-1);
      setOpen(found.length > 0);
      setSaid(
        found.length === 0
          ? ""
          : found.length === 1
            ? "1 address found. Press the down arrow to choose it."
            : `${found.length} addresses found. Press the down arrow to choose one.`,
      );
    }, REST_MS);
  }

  async function pick(suggestion: AddressSuggestion) {
    if (!lookup) return;
    close();
    asked.current++;
    const used = session.current ?? newSession();
    const typed = latest.current.line1;
    // A session ends with its pick: the next address starts another.
    session.current = null;
    let answer: Awaited<ReturnType<AddressLookup["pick"]>> | null = null;
    try {
      answer = await lookup.pick({ id: suggestion.id, session: used });
    } catch {
      // As above: what was typed stays, and the rest is typed by hand.
    }
    setSuggestions([]);
    const found = answer?.status === "ok" ? answer.address : null;
    if (!found) {
      setSaid("That address could not be filled in. Type the rest.");
      return;
    }
    // The person typed on while the answer was on its way: theirs stays.
    if (latest.current.line1 !== typed) return;
    const first = found.line1 ?? suggestion.main;
    const second = found.line2 ?? "";
    const line1 = second && without.includes("line2") ? `${second}, ${first}` : first;
    // An address in a country this form does not take: only its first line is filled, so a
    // region or postcode of another country is never put beside the country shown.
    if (found.country && !rules.countries.includes(found.country)) {
      picked.current = line1;
      onValueChange({ ...latest.current, line1 });
      setSaid("That address is in a country this form does not take. Type the rest.");
      return;
    }
    // A part this form does not show is never filled.
    const part = (name: keyof AddressValue, text: string | null | undefined) =>
      (without as readonly string[]).includes(name) ? "" : (text ?? "");
    const next: AddressValue = {
      line1,
      line2: part("line2", second),
      city: part("city", found.city),
      region: part("region", found.region),
      postalCode: part("postalCode", found.postalCode),
      country: found.country ?? latest.current.country,
    };
    picked.current = next.line1;
    onValueChange(next);
    setSaid("Address filled in.");
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) {
      if (event.key === "ArrowDown" && suggestions.length > 0) {
        event.preventDefault();
        setOpen(true);
        setActive(0);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((at) => (at + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((at) => (at <= 0 ? suggestions.length - 1 : at - 1));
    } else if (event.key === "Enter" && active >= 0) {
      // Chooses the address; the form is not sent.
      event.preventDefault();
      const chosen = suggestions[active];
      if (chosen) void pick(chosen);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  const postcodeRule = rules.postcodeRuleOf(value.country);
  const shown = open && suggestions.length > 0;

  return (
    <FieldSet data-slot="address-field" className={cn("gap-3", className)}>
      {legend ? (
        <FieldLegend variant="label" className="mb-0">
          {legend}
          {need === "optional" ? (
            <span className="pl-1 font-normal text-muted-foreground">{OPTIONAL}</span>
          ) : null}
        </FieldLegend>
      ) : null}
      <FieldGroup className="gap-3">
        <Field className="gap-1" need={required ? "required" : undefined} missing="Add an address">
          <FieldLabel>Address</FieldLabel>
          <div className="relative">
            <Input
              // The browser's own list would sit over the suggestions; it is back when they are off.
              autoComplete={looking ? "off" : "address-line1"}
              role={looking ? "combobox" : undefined}
              aria-autocomplete={looking ? "list" : undefined}
              aria-expanded={looking ? shown : undefined}
              aria-controls={shown ? listId : undefined}
              aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
              maxLength={200}
              value={value.line1}
              disabled={disabled}
              onChange={(event) => typed(event.target.value)}
              onKeyDown={onKeyDown}
              onBlur={close}
            />
            {shown ? (
              <div
                data-slot="address-suggestions"
                className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md"
              >
                <div id={listId} role="listbox" aria-label="Addresses found">
                  {suggestions.map((suggestion, i) => (
                    <div
                      key={suggestion.id}
                      id={`${listId}-${i}`}
                      role="option"
                      tabIndex={-1}
                      aria-selected={i === active}
                      className={cn(
                        "flex min-h-9 cursor-default flex-col justify-center px-3 py-1.5 text-sm max-sm:min-h-11 pointer-coarse:min-h-11",
                        i === active && "bg-accent text-accent-foreground",
                      )}
                      // Before the field loses focus, so the press is not lost.
                      onPointerDown={(event) => {
                        event.preventDefault();
                        void pick(suggestion);
                      }}
                      onPointerEnter={() => setActive(i)}
                    >
                      <span className="truncate">{suggestion.main}</span>
                      {suggestion.detail ? (
                        <span className="truncate text-xs text-muted-foreground">
                          {suggestion.detail}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
                {attribution ? (
                  // The provider's name as it gives it: never translated, never wrapped.
                  <p
                    translate="no"
                    className="border-t px-3 py-1 text-right text-xs whitespace-nowrap text-muted-foreground"
                  >
                    {attribution}
                  </p>
                ) : null}
              </div>
            ) : null}
            <span aria-live="polite" className="sr-only">
              {said}
            </span>
          </div>
        </Field>
        {without.includes("line2") ? null : (
          <Field className="gap-1" need={part}>
            <FieldLabel>Address line 2</FieldLabel>
            <Input
              autoComplete="address-line2"
              maxLength={200}
              value={value.line2}
              disabled={disabled}
              onChange={(event) => set({ line2: event.target.value })}
            />
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {without.includes("city") ? null : (
            <Field className="gap-1" need={part}>
              <FieldLabel>{cityLabel(value.country || businessCountry || "")}</FieldLabel>
              <Input
                autoComplete="address-level2"
                maxLength={200}
                value={value.city}
                disabled={disabled}
                onChange={(event) => set({ city: event.target.value })}
              />
            </Field>
          )}
          {without.includes("region") ? null : (
            <Field className="gap-1" need={part}>
              <FieldLabel>{regionLabel(value.country || businessCountry || "")}</FieldLabel>
              <RegionInput
                label={regionLabel(value.country || businessCountry || "")}
                country={value.country || null}
                regions={rules.regionNamesOf(value.country)}
                value={value.region || null}
                onValueChange={(region) => set({ region: region ?? "" })}
                disabled={disabled}
              />
            </Field>
          )}
          {without.includes("postalCode") ? null : (
            <Field className="gap-1" need={part}>
              <FieldLabel>Postcode</FieldLabel>
              <PostcodeInput
                value={value.postalCode || null}
                onValueChange={(postalCode) => set({ postalCode: postalCode ?? "" })}
                digits={postcodeRule?.digits ?? false}
                example={postcodeRule?.example}
                problem={
                  value.postalCode ? rules.postcodeProblem(value.country, value.postalCode) : null
                }
                disabled={disabled}
              />
            </Field>
          )}
        </div>
        {without.includes("country") ? null : (
          <Field
            className="gap-1"
            need={required ? "required" : undefined}
            missing="Choose a country"
          >
            <FieldLabel>Country</FieldLabel>
            <CountryPicker
              countries={rules.countries}
              value={value.country || null}
              // A state is its country's: a change of country does not keep it.
              onValueChange={(country) =>
                set((country ?? "") === value.country ? {} : { country: country ?? "", region: "" })
              }
              businessCountry={businessCountry}
              allowEmpty={!required}
              disabled={disabled}
            />
          </Field>
        )}
      </FieldGroup>
    </FieldSet>
  );
}

export {
  AddressField,
  type AddressLookup,
  type AddressRules,
  type AddressSuggestion,
  type AddressValue,
  addressLookupOf,
  EMPTY_ADDRESS,
  openAddressRules,
};
