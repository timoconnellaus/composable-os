// The gym's setup screen ("Your gym", ADR 0167 amended 2026-12-22): what each field starts as,
// the mark on an optional field's label, and Today's Get started rows. The rules (a required time zone, who
// sees the list) are the host's and are tested there (packages/core/test/setup.test.ts).
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { currencyName, currencyOfCountry } from "@composable-os/ui/lib/places";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { afterPick, shownValues } from "../src/components/setup/own-setup.tsx";

const nothingOnFile = { orgName: null, timezone: "UTC", country: null, baseCurrency: "USD" };
const picked = {};

describe("what the setup screen's fields start as", () => {
  it("a new gym: the device's zone, its country and that country's currency", () => {
    expect(
      shownValues({
        current: nothingOnFile,
        unchosen: true,
        first: true,
        device: "Australia/Sydney",
        picked,
      }),
    ).toEqual({ name: "", zone: "Australia/Sydney", country: "AU", currency: "AUD" });
    expect(
      shownValues({
        current: nothingOnFile,
        unchosen: true,
        first: true,
        device: "Pacific/Auckland",
        picked,
      }),
    ).toMatchObject({ country: "NZ", currency: "NZD" });
  });

  it("a device with no zone leaves the time zone empty, to be picked", () => {
    expect(
      shownValues({ current: nothingOnFile, unchosen: true, first: true, device: null, picked }),
    ).toEqual({ name: "", zone: null, country: null, currency: "USD" });
  });

  it("a gym already set up shows what is on file, whatever the device says", () => {
    const current = {
      orgName: "Ironbark Strength",
      timezone: "Australia/Perth",
      country: "AU",
      baseCurrency: "AUD",
    };
    expect(
      shownValues({ current, unchosen: false, first: false, device: "Europe/London", picked }),
    ).toEqual({
      name: "Ironbark Strength",
      zone: "Australia/Perth",
      country: "AU",
      currency: "AUD",
    });
  });

  it("a gym running with no time zone keeps its name and currency and is offered the device's zone", () => {
    const current = {
      orgName: "Ironbark Strength",
      timezone: "UTC",
      country: null,
      baseCurrency: "NZD",
    };
    expect(
      shownValues({ current, unchosen: true, first: false, device: "Australia/Sydney", picked }),
    ).toEqual({
      name: "Ironbark Strength",
      zone: "Australia/Sydney",
      // Its country was never set: the zone's is not written in for it.
      country: null,
      currency: "NZD",
    });
  });

  it("what the person changed wins, and an emptied zone stays empty", () => {
    expect(
      shownValues({
        current: nothingOnFile,
        unchosen: true,
        first: true,
        device: "Australia/Sydney",
        picked: { name: "Ironbark", zone: null, country: "GB", currency: "EUR" },
      }),
    ).toEqual({ name: "Ironbark", zone: null, country: "GB", currency: "EUR" });
  });
});

describe("picking a time zone", () => {
  it("a first setup: the country and the currency follow the zone", () => {
    const picked = afterPick({}, { zone: "Pacific/Auckland" }, true);
    expect(picked).toEqual({ zone: "Pacific/Auckland", country: "NZ", currency: "NZD" });
    expect(
      shownValues({
        current: nothingOnFile,
        unchosen: true,
        first: true,
        device: "Australia/Sydney",
        picked,
      }),
    ).toEqual({ name: "", zone: "Pacific/Auckland", country: "NZ", currency: "NZD" });
    // A zone in no country (UTC) leaves what was there.
    expect(afterPick(picked, { zone: "UTC" }, true)).toEqual({
      zone: "UTC",
      country: "NZ",
      currency: "NZD",
    });
  });

  it("a gym already running: only the zone changes, its country and currency stay", () => {
    const current = {
      orgName: "Ironbark Strength",
      timezone: "Australia/Sydney",
      country: "AU",
      baseCurrency: "AUD",
    };
    const picked = afterPick({}, { zone: "Pacific/Auckland" }, false);
    expect(picked).toEqual({ zone: "Pacific/Auckland" });
    expect(
      shownValues({ current, unchosen: false, first: false, device: "Australia/Sydney", picked }),
    ).toEqual({
      name: "Ironbark Strength",
      zone: "Pacific/Auckland",
      country: "AU",
      currency: "AUD",
    });
    // The same for a gym sent to the screen only for its zone (none on file).
    expect(
      shownValues({
        current: { ...current, timezone: "UTC" },
        unchosen: true,
        first: false,
        device: "Australia/Sydney",
        picked,
      }),
    ).toMatchObject({ zone: "Pacific/Auckland", country: "AU", currency: "AUD" });
  });
});

describe("picking a country or a currency", () => {
  it("a first setup: the currency follows the country, where it is known", () => {
    expect(afterPick({}, { country: "GB" }, true)).toEqual({ country: "GB", currency: "GBP" });
    expect(afterPick({ currency: "AUD" }, { country: "ZZ" }, true)).toEqual({
      country: "ZZ",
      currency: "AUD",
    });
    expect(afterPick({ currency: "AUD" }, { country: null }, true)).toEqual({
      country: null,
      currency: "AUD",
    });
  });

  it("a gym already running: a new country leaves its currency alone", () => {
    expect(afterPick({}, { country: "NZ" }, false)).toEqual({ country: "NZ" });
  });

  it("a currency is changed only by picking one", () => {
    expect(afterPick({ zone: "Australia/Sydney" }, { currency: "NZD" }, false)).toEqual({
      zone: "Australia/Sydney",
      currency: "NZD",
    });
  });
});

describe("a country's currency", () => {
  it("is known for the countries gyms are in, and unknown elsewhere", () => {
    expect(currencyOfCountry("AU")).toBe("AUD");
    expect(currencyOfCountry("NZ")).toBe("NZD");
    expect(currencyOfCountry("GB")).toBe("GBP");
    expect(currencyOfCountry("US")).toBe("USD");
    expect(currencyOfCountry("SG")).toBe("SGD");
    expect(currencyOfCountry("IE")).toBe("EUR");
    expect(currencyOfCountry("ZZ")).toBeNull();
    expect(currencyOfCountry(null)).toBeNull();
  });

  it("is named as a sentence writes it", () => {
    expect(currencyName("AUD")).toBe("Australian dollar");
    expect(currencyName("NZD")).toBe("New Zealand dollar");
  });
});

describe("a field's need", () => {
  it("marks only an optional field's label; a required one has no mark", () => {
    const optional = renderToStaticMarkup(
      <Field need="optional">
        <FieldLabel htmlFor="x">Country</FieldLabel>
      </Field>,
    );
    expect(optional).toContain('data-need="optional"');
    expect(optional).toContain('data-slot="field-optional"');
    expect(optional).toContain("(optional)");
    const required = renderToStaticMarkup(
      <Field need="required" missing="Enter the gym's name">
        <FieldLabel htmlFor="y">Gym name</FieldLabel>
      </Field>,
    );
    expect(required).toContain('data-need="required"');
    expect(required).not.toContain("field-optional");
    // Its words show only once the form is submitted with it empty.
    expect(required).not.toContain("Enter the gym");
  });
});
