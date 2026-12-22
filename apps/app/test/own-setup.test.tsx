// The gym's setup screen ("Your gym", ADR 0167 amended 2026-12-22): what each field starts as,
// the grey word after a label, and Today's Get started rows. The rules (a required time zone, who
// sees the list) are the host's and are tested there (packages/core/test/setup.test.ts).
import { FieldLabel } from "@composable-os/ui/components/field";
import { FieldNeed } from "@composable-os/ui/components/field-need";
import { currencyName, currencyOfCountry } from "@composable-os/ui/lib/places";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { shownValues } from "../src/components/setup/own-setup.tsx";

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
      country: "AU",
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
  it("is a grey word inside the label, said with its name", () => {
    const html = renderToStaticMarkup(
      <FieldLabel htmlFor="x">
        Gym name
        <FieldNeed need="required" />
      </FieldLabel>,
    );
    expect(html).toContain('data-slot="field-need"');
    expect(html).toContain('data-need="required"');
    expect(html).toContain("text-muted-foreground");
    expect(html).toMatch(/Gym name<span[^>]*>required<\/span>/);
    expect(renderToStaticMarkup(<FieldNeed need="optional" />)).toContain(">optional<");
  });
});
