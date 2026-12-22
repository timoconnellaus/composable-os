// A product's own setup screen (the gym's "Your gym"; the owner, 2026-12-22): one screen in place
// of the setup wizard's steps. A form (docs/screen-standards.md, E2): the business's name, its
// time zone, its country and its currency, each marked required or optional.
//
// It holds nothing of its own. What it shows is the organisation's general settings
// (`settings.get`) and what it saves is the same (`settings.update`): one source of truth, the one
// Settings reads. The host says which product has the screen and its words (`setup.status`), and
// refuses to close setup without a time zone (`setup.finish`); this mirrors that with a line under
// the field.

import { formatClock, formatDay, viewerTimeZone } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { COMMON_CURRENCIES, COUNTRY_CODES } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { FieldNeed } from "@composable-os/ui/components/field-need";
import { Input } from "@composable-os/ui/components/input";
import { CountryPicker, TimeZonePicker } from "@composable-os/ui/components/place-inputs";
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
  const [tried, setTried] = useState(false);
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
  const currencies = [...new Set([currency, current.baseCurrency, ...COMMON_CURRENCIES])];

  const nameMissing = tried && !name.trim();
  const zoneMissing = tried && !zone;
  const busy = update.isPending || finish.isPending;

  async function save() {
    setTried(true);
    if (!name.trim()) {
      document.getElementById("setup-name")?.focus();
      return;
    }
    if (!zone) {
      document.getElementById("setup-zone")?.focus();
      return;
    }
    try {
      await update.mutateAsync({
        orgName: name.trim(),
        timezone: zone,
        country,
        baseCurrency: currency,
      });
      if (closing) {
        await finish.mutateAsync({ outcome: "completed" });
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
    <form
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
        <Field className="gap-1.5">
          <FieldLabel htmlFor="setup-name">
            {screen.nameLabel}
            <FieldNeed need="required" />
          </FieldLabel>
          <Input
            id="setup-name"
            value={name}
            maxLength={200}
            autoComplete="organization"
            aria-required
            aria-invalid={nameMissing || undefined}
            onChange={(event) => setPicked((before) => ({ ...before, name: event.target.value }))}
          />
          {nameMissing && <FieldError>{screen.nameMissing}</FieldError>}
        </Field>
        <Field className="gap-1.5">
          <FieldLabel htmlFor="setup-zone">
            Time zone
            <FieldNeed need="required" />
          </FieldLabel>
          <TimeZonePicker
            id="setup-zone"
            value={zone}
            invalid={zoneMissing}
            onValueChange={(next) => pick({ zone: next })}
          />
          {zoneMissing && <FieldError>Pick a time zone</FieldError>}
          {zone && now && <FieldDescription>{nowIn(zone, now)}</FieldDescription>}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="gap-1.5">
            <FieldLabel htmlFor="setup-country">
              Country
              <FieldNeed need="optional" />
            </FieldLabel>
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
          <Field className="gap-1.5">
            <FieldLabel htmlFor="setup-currency">
              Currency
              <FieldNeed need="required" />
            </FieldLabel>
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
    </form>
  );
}
