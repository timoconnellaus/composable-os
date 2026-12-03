"use client";

import { DISPLAY_LOCALE } from "@composable-os/client";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import * as React from "react";

// A phone number: the country's calling code, then the number as it is said in that country,
// grouped as it is typed (`0412 345 678`), and held in E.164 (`+61412345678`), the one form a
// text message or a call can be sent to. Not shadcn's. A small table of its own rather than a
// library: the countries a business here meets, grouped where we know how, as typed elsewhere.

/** The words the phone input says, in English unless a screen passes its own. */
export type PhoneInputWords = {
  /** The country code select's name. */
  country: string;
  /** Fewer digits than a number in the chosen country has. */
  tooShort: string;
  /** More digits than a number in the chosen country has. */
  tooLong: string;
};

const WORDS: PhoneInputWords = {
  country: "Country code",
  tooShort: "Enter the whole number, with its area code.",
  tooLong: "This number has too many digits.",
};

type Grouping = {
  /** Digits before the number proper when it is dialled at home: `0` in Australia. */
  trunk?: string;
  /** What a number is written with at home before it (its trunk digit, or nothing). */
  home: (nsn: string) => string;
  /** The group sizes for a number starting this way (with the trunk digit, if typed). */
  groups: (digits: string) => number[];
  /** How many digits a whole number has, without the trunk. */
  lengths: (nsn: string) => [number, number];
  /** `(415) 555-0123` rather than spaces. */
  american?: boolean;
};

const AU: Grouping = {
  trunk: "0",
  // 13 and 1300 numbers are dialled as they are.
  home: (nsn) => (nsn.startsWith("1") ? "" : "0"),
  groups: (d) =>
    /^0?4/.test(d) || /^1[38]00/.test(d)
      ? d.startsWith("0") || d.startsWith("1")
        ? [4, 3, 3]
        : [3, 3, 3]
      : /^13/.test(d)
        ? [2, 2, 2]
        : d.startsWith("0")
          ? [2, 4, 4]
          : [1, 4, 4],
  lengths: (nsn) => (/^1[38]00/.test(nsn) ? [10, 10] : /^13/.test(nsn) ? [6, 6] : [9, 9]),
};

const NZ: Grouping = {
  trunk: "0",
  home: () => "0",
  groups: (d) =>
    /^0?2/.test(d)
      ? d.startsWith("0")
        ? [3, 3, 4]
        : [2, 3, 4]
      : /^0?(800|508)/.test(d)
        ? d.startsWith("0")
          ? [4, 3, 3]
          : [3, 3, 3]
        : d.startsWith("0")
          ? [2, 3, 4]
          : [1, 3, 4],
  lengths: (nsn) => (nsn.startsWith("2") ? [8, 10] : [8, 9]),
};

const GB: Grouping = {
  trunk: "0",
  home: () => "0",
  groups: (d) =>
    /^0?2/.test(d)
      ? d.startsWith("0")
        ? [3, 4, 4]
        : [2, 4, 4]
      : d.startsWith("0")
        ? [5, 6]
        : [4, 6],
  lengths: () => [9, 10],
};

const NANP: Grouping = {
  // A leading 1 is passed over when typed, and never written.
  trunk: "1",
  home: () => "",
  groups: () => [3, 3, 4],
  lengths: () => [10, 10],
  american: true,
};

/** The countries offered: ISO code, calling code, and how its numbers group when we know. */
// `trunk`: the digit a number is dialled with at home and left out after the calling code
// (`06 12 34 56 78` in France is `+33612345678`).
const COUNTRIES: { code: string; dial: string; trunk?: string; grouping?: Grouping }[] = [
  { code: "AE", dial: "971", trunk: "0" },
  { code: "AR", dial: "54", trunk: "0" },
  { code: "AT", dial: "43", trunk: "0" },
  { code: "AU", dial: "61", grouping: AU },
  { code: "BE", dial: "32", trunk: "0" },
  { code: "BR", dial: "55", trunk: "0" },
  { code: "CA", dial: "1", grouping: NANP },
  { code: "CH", dial: "41", trunk: "0" },
  { code: "CL", dial: "56" },
  { code: "CN", dial: "86", trunk: "0" },
  { code: "DE", dial: "49", trunk: "0" },
  { code: "DK", dial: "45" },
  { code: "ES", dial: "34" },
  { code: "FI", dial: "358", trunk: "0" },
  { code: "FJ", dial: "679" },
  { code: "FR", dial: "33", trunk: "0" },
  { code: "GB", dial: "44", grouping: GB },
  { code: "GR", dial: "30" },
  { code: "HK", dial: "852" },
  { code: "ID", dial: "62", trunk: "0" },
  { code: "IE", dial: "353", trunk: "0" },
  { code: "IL", dial: "972", trunk: "0" },
  { code: "IN", dial: "91", trunk: "0" },
  { code: "IT", dial: "39" },
  { code: "JP", dial: "81", trunk: "0" },
  { code: "KR", dial: "82", trunk: "0" },
  { code: "LK", dial: "94", trunk: "0" },
  { code: "MX", dial: "52" },
  { code: "MY", dial: "60", trunk: "0" },
  { code: "NL", dial: "31", trunk: "0" },
  { code: "NO", dial: "47" },
  { code: "NZ", dial: "64", grouping: NZ },
  { code: "PG", dial: "675" },
  { code: "PH", dial: "63", trunk: "0" },
  { code: "PL", dial: "48" },
  { code: "PT", dial: "351" },
  { code: "SA", dial: "966", trunk: "0" },
  { code: "SE", dial: "46", trunk: "0" },
  { code: "SG", dial: "65" },
  { code: "TH", dial: "66", trunk: "0" },
  { code: "TW", dial: "886", trunk: "0" },
  { code: "US", dial: "1", grouping: NANP },
  { code: "VN", dial: "84", trunk: "0" },
  { code: "WS", dial: "685" },
  { code: "ZA", dial: "27", trunk: "0" },
];

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));
const digitsOf = (text: string) => text.replace(/\D/g, "");
type Country = (typeof COUNTRIES)[number];

/** The number without the trunk digit it was typed with at home. */
function withoutTrunk(country: Country | undefined, digits: string): string {
  const trunk = country?.grouping?.trunk ?? country?.trunk;
  return trunk && digits.startsWith(trunk) ? digits.slice(trunk.length) : digits;
}

/** The number as it is dialled at home: its trunk digit, then the rest. */
const atHome = (country: Country, nsn: string) =>
  `${country.grouping ? country.grouping.home(nsn) : (country.trunk ?? "")}${nsn}`;

/** The country whose calling code starts `digits`, the `preferred` one first (+1 is two). */
function countryOfDial(digits: string, preferred?: string) {
  const first = preferred ? byCode.get(preferred) : undefined;
  if (first && digits.startsWith(first.dial)) return first;
  return [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial));
}

/** The number as typed, grouped as it is said in the country; as typed where we don't know. */
export function formatPhoneNational(country: string, typed: string): string {
  const grouping = byCode.get(country)?.grouping;
  if (!grouping) return typed;
  const digits = digitsOf(typed);
  if (!digits) return "";
  if (grouping.american) {
    const nsn = grouping.trunk && digits.startsWith(grouping.trunk) ? digits.slice(1) : digits;
    const lead = nsn === digits ? "" : `${grouping.trunk} `;
    if (nsn.length <= 3) return `${lead}${nsn}`;
    const rest = nsn.length <= 6 ? nsn.slice(3) : `${nsn.slice(3, 6)}-${nsn.slice(6)}`;
    return `${lead}(${nsn.slice(0, 3)}) ${rest}`;
  }
  const out: string[] = [];
  let at = 0;
  const sizes = grouping.groups(digits);
  for (const [i, size] of sizes.entries()) {
    if (at >= digits.length) break;
    // The last group takes what is left over: a number longer than we know is still shown.
    const end = i === sizes.length - 1 ? digits.length : at + size;
    out.push(digits.slice(at, end));
    at = end;
  }
  return out.join(" ");
}

/** A number typed in a country as E.164: `+61412345678`. "" when no digit was typed. */
export function toE164(country: string, typed: string): string {
  const found = byCode.get(country);
  const digits = digitsOf(typed);
  if (!found || !digits) return "";
  const nsn = withoutTrunk(found, digits);
  return `+${found.dial}${nsn}`;
}

/** An E.164 number as the country and the number dialled at home (with its trunk digit). */
function fromE164(value: string, preferred: string): { country: string; text: string } {
  const digits = digitsOf(value);
  if (!digits) return { country: preferred, text: "" };
  const found = countryOfDial(digits, preferred);
  if (!found) return { country: preferred, text: value };
  const nsn = digits.slice(found.dial.length);
  const typed = atHome(found, nsn);
  return { country: found.code, text: formatPhoneNational(found.code, typed) };
}

function problemOf(country: string, typed: string, words: PhoneInputWords): string | null {
  const digits = digitsOf(typed);
  if (!digits) return null;
  const found = byCode.get(country);
  const grouping = found?.grouping;
  const nsn = withoutTrunk(found, digits);
  // E.164 allows 15 digits in all; a country we don't know has a number of 4 or more.
  const [least, most] = grouping?.lengths(nsn) ?? [4, 15 - (found?.dial.length ?? 0)];
  if (nsn.length < least) return words.tooShort;
  if (nsn.length > most) return words.tooLong;
  return null;
}

let regionNames: Intl.DisplayNames | null | undefined;
function countryName(code: string, locale?: string): string {
  try {
    if (locale) return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
    regionNames ??= new Intl.DisplayNames([DISPLAY_LOCALE], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    regionNames = null;
    return code;
  }
}

type PhoneInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "children"
> & {
  /** The number in E.164 (`+61412345678`), or "" for none. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** The country chosen when there is no number yet (ISO code): the business's own. */
  country?: string;
  /** The countries offered (ISO codes); every one we know by default. */
  countries?: readonly string[];
  /** The language the countries are named in. */
  locale?: string;
  /** What is wrong with the number, when it is checked (on leaving the field), or null. */
  onProblem?: (problem: string | null) => void;
  words?: Partial<PhoneInputWords>;
  /** The country list starts open (a preview of it). */
  defaultListOpen?: boolean;
};

function PhoneInput({
  value,
  defaultValue,
  onValueChange,
  country: home = "AU",
  countries,
  locale,
  onProblem,
  words,
  defaultListOpen,
  name,
  form,
  disabled,
  readOnly,
  className,
  onBlur,
  ...props
}: PhoneInputProps) {
  const w = { ...WORDS, ...words };
  const [state, setState] = React.useState(() => fromE164(value ?? defaultValue ?? "", home));
  const emitted = React.useRef(value ?? defaultValue ?? "");
  const current = value ?? emitted.current;

  // A value from outside (a record loaded, a form reset) is shown as its country says it.
  React.useEffect(() => {
    if (value !== undefined && value !== emitted.current) {
      emitted.current = value;
      setState(fromE164(value, home));
    }
  }, [value, home]);

  const [problem, setProblem] = React.useState<string | null>(null);
  const report = (next: string | null) => {
    if (next === problem) return;
    setProblem(next);
    onProblem?.(next);
  };

  const emit = (next: { country: string; text: string }) => {
    setState(next);
    const e164 = next.text.trim().startsWith("+")
      ? `+${digitsOf(next.text)}`
      : toE164(next.country, next.text);
    if (e164 !== current) {
      emitted.current = e164;
      onValueChange?.(e164);
    }
  };

  // The caret stays after the same digit when the grouping moves the spaces around it.
  const input = React.useRef<HTMLInputElement>(null);
  const caret = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const wanted = caret.current;
    const element = input.current;
    if (wanted === null || !element || document.activeElement !== element) return;
    caret.current = null;
    let seen = 0;
    let at = 0;
    while (at < state.text.length && seen < wanted) {
      if (/\d/.test(state.text[at] ?? "")) seen++;
      at++;
    }
    element.setSelectionRange(at, at);
  });

  const offered = (countries ?? COUNTRIES.map((c) => c.code)).filter((c) => byCode.has(c));
  if (!offered.includes(state.country)) offered.unshift(state.country);
  const options = offered
    .map((code) => ({ code, dial: byCode.get(code)?.dial ?? "", name: countryName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const dial = byCode.get(state.country)?.dial ?? "";
  const invalid = props["aria-invalid"] || !!problem || undefined;

  const prefixClass =
    "flex h-9 shrink-0 items-center rounded-r-none border-r-0 max-sm:min-h-11 pointer-coarse:min-h-11";
  return (
    <div data-slot="phone-input" className={cn("flex w-full min-w-0", className)}>
      {readOnly ? (
        <span
          className={cn(
            prefixClass,
            "rounded-l-md border border-input px-3 text-sm text-muted-foreground dark:bg-input/30",
          )}
        >
          {state.country} +{dial}
        </span>
      ) : (
        <Select
          value={state.country}
          disabled={disabled}
          defaultOpen={defaultListOpen}
          onValueChange={(next) => {
            // The number stays as typed; only its code changes.
            const typed = state.text.trim().startsWith("+") ? digitsOf(state.text) : state.text;
            emit({ country: next, text: formatPhoneNational(next, typed) });
            report(null);
          }}
        >
          <SelectTrigger
            aria-label={w.country}
            aria-invalid={invalid}
            className={cn(prefixClass, "focus-visible:z-10")}
          >
            <SelectValue>
              {state.country} +{dial}
            </SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="max-h-72">
            {options.map((o) => (
              <SelectItem key={o.code} value={o.code}>
                {o.name}
                <span className="text-muted-foreground in-data-[highlighted]:text-accent-foreground">
                  +{o.dial}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Input
        ref={input}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        disabled={disabled}
        readOnly={readOnly}
        value={state.text}
        className="min-w-0 flex-1 rounded-l-none focus-visible:z-10 max-sm:h-11 pointer-coarse:h-11"
        onChange={(event) => {
          const typed = event.target.value;
          const before = digitsOf(typed.slice(0, event.target.selectionStart ?? typed.length));
          // A whole number pasted or filled in (`+61 412 345 678`) chooses its own country.
          if (typed.trim().startsWith("+")) {
            const digits = digitsOf(typed);
            const found = countryOfDial(digits, state.country);
            if (found && digits.length > found.dial.length) {
              const nsn = digits.slice(found.dial.length);
              const text = formatPhoneNational(found.code, atHome(found, nsn));
              caret.current = digitsOf(text).length;
              emit({ country: found.code, text });
              return;
            }
            emit({ country: state.country, text: typed });
            return;
          }
          caret.current = before.length;
          emit({ country: state.country, text: formatPhoneNational(state.country, typed) });
          if (problem) report(problemOf(state.country, typed, w));
        }}
        onBlur={(event) => {
          onBlur?.(event);
          report(problemOf(state.country, state.text, w));
        }}
        {...props}
        aria-invalid={invalid}
      />
      {name ? <input type="hidden" name={name} form={form} value={current} /> : null}
    </div>
  );
}

export { PhoneInput };
