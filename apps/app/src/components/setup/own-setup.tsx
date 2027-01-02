// A product's own setup screen (the gym's "Your gym"; the owner, 2026-12-22): one screen in place
// of the setup wizard's steps. A form (docs/screen-standards.md, E2): the business's name, its
// time zone, its country and its currency. Only the optional one is marked (ADR 1317); a required
// one left empty says what it needs under itself when the form is submitted.
//
// It holds nothing of its own. What it shows is the organisation's general settings
// (`settings.get`) and what it saves is the same (`settings.update`): one source of truth, the one
// Settings reads. The host says which product has the screen and its words (`setup.status`), and
// refuses to close setup without a time zone (`setup.finish`); the Form mirrors that with a line
// under the field.

import { formatClock, formatDay, viewerTimeZone } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { COMMON_CURRENCIES, COUNTRY_CODES } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Form,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { CountryPicker, TimeZonePicker } from "@composable-os/ui/components/place-inputs";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { countryOfZone, currencyName, currencyOfCountry } from "@composable-os/ui/lib/places";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { ErrorState } from "../empty-state.tsx";

type Setup = CoreOutput<"setup.status">;

/** The clock and the weekday in a zone, as the line under the field says them. */
function nowIn(zone: string, at: Date): string {
  // formatDay's weekday comes before the day's number: "Monday 22".
  const weekday = formatDay(at, { zone, weekday: "long", month: false, year: false }).split(" ")[0];
  return `It is ${formatClock(at, zone)} on ${weekday} there.`;
}

/** The moment, read again every half minute, and null until the page is in the browser. */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The device's own time zone once the page is in the browser, or null: before then, and where the
 * device gives none (it then says UTC, which no business picks by accident, so it is not offered).
 */
function useDeviceZone(): string | null {
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => {
    const device = viewerTimeZone();
    setZone(device === "UTC" ? null : device);
  }, []);
  return zone;
}

/**
 * What each field shows: what the person changed, else what is on file, else what the device and
 * the place suggest (U22). Pure, so the defaults are tested without a browser.
 */
/** What the person changed on the screen; a field is undefined where they have not. */
export interface Picked {
  name?: string | undefined;
  zone?: string | null | undefined;
  country?: string | null | undefined;
  currency?: string | undefined;
  /** The way a new business starts (`SetupStart`), by its key. */
  start?: string | undefined;
}

/**
 * What a pick changes. In a first setup the country follows the time zone and the currency the
 * country, since nothing on file was chosen by anyone. A business already running keeps its
 * country and currency whatever zone or country is picked: each changes only when the person
 * changes that field (a new currency relabels every amount, it converts none).
 */
export function afterPick(
  picked: Picked,
  pick: { zone: string | null } | { country: string | null } | { currency: string },
  first: boolean,
): Picked {
  if ("currency" in pick) return { ...picked, currency: pick.currency };
  if ("country" in pick) {
    const theirs = first ? currencyOfCountry(pick.country) : null;
    return { ...picked, country: pick.country, ...(theirs ? { currency: theirs } : {}) };
  }
  const next = { ...picked, zone: pick.zone };
  const country = first ? countryOfZone(pick.zone) : null;
  return country ? afterPick(next, { country }, first) : next;
}

export function shownValues({
  current,
  unchosen,
  first,
  device,
  picked,
}: {
  /** The organisation's general settings on file. */
  current: Pick<CoreOutput<"settings.get">, "orgName" | "timezone" | "country" | "baseCurrency">;
  /** No time zone is chosen yet: the one on file is only the host's fallback. */
  unchosen: boolean;
  /** A first setup: nothing on file was chosen by anyone. */
  first: boolean;
  /** The device's zone, or null where it gives none. */
  device: string | null;
  picked: Picked;
}): { name: string; zone: string | null; country: string | null; currency: string } {
  const name = picked.name ?? current.orgName ?? "";
  // No zone chosen yet: the device's is offered, and can be changed.
  const zone = picked.zone === undefined ? (unchosen ? device : current.timezone) : picked.zone;
  // A new business's country is its zone's; one already running keeps what is on file, set or not.
  const country =
    picked.country === undefined
      ? (current.country ?? (first ? countryOfZone(zone) : null))
      : picked.country;
  // A new business's currency is its country's; one already running keeps its own until changed.
  const currency =
    picked.currency ?? (first ? currencyOfCountry(country) : null) ?? current.baseCurrency;
  return { name, zone, country, currency };
}

export function OwnSetup({ setup }: { setup: Setup & { screen: NonNullable<Setup["screen"]> } }) {
  const { screen } = setup;
  const navigate = useNavigate();
  const settings = useOp("settings.get", {});
  const update = useOpMutation("settings.update", { invalidates: ["settings.", "setup."] });
  const finish = useOpMutation("setup.finish", { invalidates: ["setup."] });
  const device = useDeviceZone();
  const now = useNow();
  // Each field is undefined until the person changes it: it then shows what is on file.
  const [picked, setPicked] = useState<Picked>({});
  // Setup is open (a first setup, or a business not yet asked for its time zone): this closes it.
  // As it was when the screen opened, so closing it does not redraw the buttons on the way out.
  const [closing] = useState(setup.open);

  if (settings.isError) {
    return (
      <ErrorState
        title="The details could not be loaded"
        error={settings.error}
        onRetry={() => void settings.refetch()}
      />
    );
  }
  if (!settings.data) return <Skeleton className="h-80 w-full max-w-[30rem]" />;
  const current = settings.data;
  const unchosen = setup.needs.includes("timezone");
  const first = setup.status === "pending";

  const { name, zone, country, currency } = shownValues({
    current,
    unchosen,
    first,
    device,
    picked,
  });
  const pick = (what: Parameters<typeof afterPick>[1]) =>
    setPicked((before) => afterPick(before, what, first));
  // How a new business starts: only a first setup asks, and the first choice is picked already.
  const starts = first ? screen.starts : null;
  const start = picked.start ?? starts?.choices[0]?.key;
  const currencies = [...new Set([currency, current.baseCurrency, ...COMMON_CURRENCIES])];

  const busy = update.isPending || finish.isPending;

  // Run by the Form only when no required field is empty: it goes to the first one otherwise.
  async function save() {
    if (!name.trim() || !zone) return;
    try {
      await update.mutateAsync({
        orgName: name.trim(),
        timezone: zone,
        country,
        baseCurrency: currency,
      });
      if (closing) {
        await finish.mutateAsync({
          outcome: "completed",
          ...(starts && start ? { start } : {}),
        });
        await navigate({ to: "/" });
      } else {
        toast.success("Saved");
        await navigate({ to: "/settings/general" });
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Form
      className="flex w-full max-w-[30rem] flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h1
        className="font-heading text-2xl tracking-tight outline-none"
        data-page-title
        tabIndex={-1}
      >
        {screen.title}
      </h1>
      {/* On a phone every control is a 44px target; the pickers' own height is a desk's. */}
      <div className="flex flex-col gap-4 max-sm:[&_[role=combobox]]:min-h-11 max-sm:[&_input]:h-11">
        <Field
          className="gap-1.5"
          need="required"
          missing={screen.nameMissing}
          empty={!name.trim()}
        >
          <FieldLabel htmlFor="setup-name">{screen.nameLabel}</FieldLabel>
          <Input
            id="setup-name"
            value={name}
            maxLength={200}
            autoComplete="organization"
            onChange={(event) => setPicked((before) => ({ ...before, name: event.target.value }))}
          />
        </Field>
        <Field className="gap-1.5" need="required" missing="Pick a time zone" empty={!zone}>
          <FieldLabel htmlFor="setup-zone">Time zone</FieldLabel>
          <TimeZonePicker
            id="setup-zone"
            value={zone}
            onValueChange={(next) => pick({ zone: next })}
          />
          {zone && now && <FieldDescription>{nowIn(zone, now)}</FieldDescription>}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="gap-1.5" need="optional">
            <FieldLabel htmlFor="setup-country">Country</FieldLabel>
            <CountryPicker
              id="setup-country"
              countries={COUNTRY_CODES}
              value={country}
              onValueChange={(code) => pick({ country: code })}
              businessCountry={countryOfZone(zone)}
              allowEmpty
              emptyLabel="Not set"
            />
          </Field>
          {/* Always holds a value, so it is not a question: no need and no mark. */}
          <Field className="gap-1.5">
            <FieldLabel htmlFor="setup-currency">Currency</FieldLabel>
            <Select value={currency} onValueChange={(code) => pick({ currency: code })}>
              <SelectTrigger id="setup-currency" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((code) => (
                  <SelectItem key={code} value={code}>
                    {currencyName(code)} ({code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        {starts && (
          <FieldSet className="gap-2">
            <FieldLegend variant="label">{starts.label}</FieldLegend>
            <RadioGroup
              value={start ?? ""}
              onValueChange={(key) => setPicked((before) => ({ ...before, start: key }))}
              aria-label={starts.label}
            >
              {starts.choices.map((choice) => (
                <OptionCard
                  key={choice.key}
                  value={choice.key}
                  title={choice.label}
                  line={choice.line}
                  kind={choice.key === start ? "chosen" : "open"}
                />
              ))}
            </RadioGroup>
            <FieldDescription>You can change any of this later in Settings.</FieldDescription>
          </FieldSet>
        )}
      </div>
      <div className="flex justify-end gap-2 max-sm:flex-col-reverse max-sm:[&>*]:h-11">
        {!closing && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => void navigate({ to: "/settings/general" })}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : closing ? "Continue" : "Save"}
        </Button>
      </div>
    </Form>
  );
}
