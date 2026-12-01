// The place pickers (ADR 0023, amended 2026-12-01; UI rules U5, U19, U22): a time zone is found
// by its city or its country and shows its offset, the business's zone first; a country is picked
// by its name; a state comes from its country's list (the same codes the host checks); a postcode
// has the number pad where the country's are digits; a value typed before the lists is shown,
// with a line asking for a proper one.
import {
  COUNTRY_CODES,
  POSTCODE_RULES,
  REGION_CODES,
  REGION_NAMES,
  regionNamesOf,
} from "@composable-os/core/client";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
  TimeZonePicker,
} from "@composable-os/ui/components/place-inputs";
import { matchOptions } from "@composable-os/ui/components/search-select";
import {
  browserTimeZones,
  countryName,
  countryOfZone,
  zoneCity,
  zoneOffset,
} from "@composable-os/ui/lib/places";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

const noop = () => undefined;

describe("the pickers' data", () => {
  it("names every region the host checks, and no other", () => {
    expect(Object.keys(REGION_NAMES).sort()).toEqual(Object.keys(REGION_CODES).sort());
    for (const [country, codes] of Object.entries(REGION_CODES)) {
      expect(Object.keys(REGION_NAMES[country] ?? {}).sort()).toEqual([...codes].sort());
    }
  });

  it("knows the country of nearly every zone the runtime lists, old names among them", () => {
    expect(countryOfZone("Australia/Sydney")).toBe("AU");
    expect(countryOfZone("Asia/Bangkok")).toBe("TH");
    expect(countryOfZone("Asia/Calcutta")).toBe("IN");
    expect(countryOfZone("Europe/Kiev")).toBe("UA");
    expect(countryOfZone("UTC")).toBeNull();
    const zones = browserTimeZones().filter((z) => !z.startsWith("Etc/") && z !== "UTC");
    const unplaced = zones.filter((z) => !countryOfZone(z));
    expect(unplaced).toEqual([]);
    // Every country a zone is in is one the host takes.
    for (const zone of zones) expect(COUNTRY_CODES).toContain(countryOfZone(zone));
  });

  it("says a zone's place and offset as a person does", () => {
    expect(zoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(zoneOffset("Asia/Kolkata", new Date("2026-06-01T00:00:00Z"))).toBe("GMT+5:30");
    expect(zoneOffset("Australia/Sydney", new Date("2026-01-01T00:00:00Z"))).toBe("GMT+11");
    expect(zoneOffset("Not/AZone")).toBe("");
  });

  it("names every country the host takes", () => {
    for (const code of COUNTRY_CODES) expect(countryName(code)).not.toBe(code);
    expect(countryName("AU")).toBe("Australia");
  });

  it("finds a zone by its city or its country, and every word typed", () => {
    const options = [
      { value: "Australia/Sydney", label: "Sydney", detail: "Australia · GMT+11", keywords: "AU" },
      { value: "Asia/Bangkok", label: "Bangkok", detail: "Thailand · GMT+7", keywords: "TH" },
      { value: "Australia/Perth", label: "Perth", detail: "Australia · GMT+8", keywords: "AU" },
    ];
    expect(matchOptions(options, "thai").map((o) => o.label)).toEqual(["Bangkok"]);
    expect(matchOptions(options, "australia").map((o) => o.label)).toEqual(["Sydney", "Perth"]);
    expect(matchOptions(options, "australia per").map((o) => o.label)).toEqual(["Perth"]);
    expect(matchOptions(options, "Australia/Sydney").map((o) => o.label)).toEqual(["Sydney"]);
    expect(matchOptions(options, "  ")).toHaveLength(3);
  });

  it("gives digits-only postcodes the number pad, and no other", () => {
    expect(POSTCODE_RULES.AU?.digits).toBe(true);
    expect(POSTCODE_RULES.GB?.digits).toBe(false);
  });
});

describe("the pickers drawn", () => {
  it("shows a zone with its country and offset, and an empty one as the business's", () => {
    const picked = renderToStaticMarkup(
      <TimeZonePicker value="Asia/Bangkok" onValueChange={noop} businessZone="Australia/Sydney" />,
    );
    expect(picked).toContain("Bangkok");
    expect(picked).toContain("Thailand · GMT+7");
    const empty = renderToStaticMarkup(
      <TimeZonePicker
        value={null}
        onValueChange={noop}
        businessZone="Australia/Sydney"
        allowEmpty
      />,
    );
    expect(empty).toContain("Same as the business: Australia/Sydney");
  });

  it("shows a zone typed before the picker, asking for the one it is in", () => {
    const html = renderToStaticMarkup(<TimeZonePicker value="Sydney" onValueChange={noop} />);
    expect(html).toContain("Sydney");
    expect(html).toContain("is not a time zone on the list");
  });

  it("shows a country by its name, and a typed one with the country it names", () => {
    expect(
      renderToStaticMarkup(
        <CountryPicker countries={COUNTRY_CODES} value="NZ" onValueChange={noop} />,
      ),
    ).toContain("New Zealand");
    expect(
      renderToStaticMarkup(
        <CountryPicker countries={COUNTRY_CODES} value="Australia" onValueChange={noop} />,
      ),
    ).toContain("Pick Australia from the list to keep it.");
  });

  it("picks a state from its country's list, and types one elsewhere", () => {
    const listed = renderToStaticMarkup(
      <RegionInput country="AU" regions={regionNamesOf("AU")} value="NSW" onValueChange={noop} />,
    );
    expect(listed).toContain("New South Wales");
    expect(listed).toContain('role="combobox"');
    const typed = renderToStaticMarkup(
      <RegionInput
        country="AU"
        regions={regionNamesOf("AU")}
        value="New South Wales"
        onValueChange={noop}
      />,
    );
    expect(typed).toContain("Pick New South Wales from the list to keep it.");
    const free = renderToStaticMarkup(
      <RegionInput country="GB" regions={null} value="Kent" onValueChange={noop} />,
    );
    expect(free).toContain('value="Kent"');
    expect(free).not.toContain('role="combobox"');
  });

  it("types a postcode with the number pad and says what is wrong with it", () => {
    const html = renderToStaticMarkup(
      <PostcodeInput
        value="250"
        onValueChange={noop}
        digits
        example="2000"
        problem="A postcode in Australia is 4 digits, like 2000"
      />,
    );
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('autoComplete="postal-code"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("A postcode in Australia is 4 digits, like 2000");
  });
});
