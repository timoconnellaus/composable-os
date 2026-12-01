// Where something is, checked by the host (ADR 0023, amended 2026-12-01): a country field holds
// an ISO 3166-1 alpha-2 code; a region or postcode format is checked against the country beside
// it; a text field that becomes a country keeps the values it had; an empty country on a new record
// is the business's; an organisation's address and a person's time zone are checked the same way.
import { describe, expect, it } from "vitest";
import {
  type ActingUser,
  COUNTRY_CODES,
  countryCodeOf,
  invoke,
  isCountryCode,
  POSTCODE_RULES,
  postcodeProblem,
  REGION_CODES,
  regionCodeOf,
  regionCodesOf,
  regionProblem,
} from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

/** A refused call's message with its details (a field's own words are in the details). */
async function refused(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (error) {
    const e = error as { message?: string; details?: unknown };
    return `${e.message} ${JSON.stringify(e.details ?? {})}`;
  }
  throw new Error("expected a refusal, and the call succeeded");
}

describe("the place rules", () => {
  it("knows every assigned country code, in capitals only", () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(new Set(COUNTRY_CODES).size).toBe(249);
    expect(isCountryCode("AU")).toBe(true);
    expect(isCountryCode("au")).toBe(false);
    expect(isCountryCode("XX")).toBe(false);
    expect(isCountryCode("Australia")).toBe(false);
  });

  it("reads a country or a region written by its name, and nothing it does not name", () => {
    expect(countryCodeOf("AU")).toBe("AU");
    expect(countryCodeOf(" au ")).toBe("AU");
    expect(countryCodeOf("Australia")).toBe("AU");
    expect(countryCodeOf("new zealand")).toBe("NZ");
    expect(countryCodeOf("USA")).toBe("US");
    expect(countryCodeOf("United Kingdom")).toBe("GB");
    expect(countryCodeOf("UK")).toBe("GB");
    expect(countryCodeOf("Austral")).toBeNull();
    expect(countryCodeOf("XX")).toBeNull();
    expect(countryCodeOf("")).toBeNull();
    expect(regionCodeOf("NZ", "Otago")).toBe("OTA");
    expect(regionCodeOf("AU", "New South Wales")).toBe("NSW");
    expect(regionCodeOf("AU", "nsw")).toBe("NSW");
    expect(regionCodeOf("au", "  queensland ")).toBe("QLD");
    expect(regionCodeOf("NZ", "Manawatu Whanganui")).toBe("MWT");
    expect(regionCodeOf("NZ", "hawkes bay")).toBe("HKB");
    expect(regionCodeOf("US", "Washington")).toBe("WA");
    expect(regionCodeOf("AU", "Sydney")).toBeNull();
    expect(regionCodeOf("AU", "Otago")).toBeNull();
    expect(regionCodeOf("GB", "Kent")).toBeNull();
  });

  it("lists the regions of the countries it knows, and takes any region elsewhere", () => {
    expect(regionCodesOf("AU")).toEqual(["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"]);
    expect(regionCodesOf("US")).toHaveLength(56);
    expect(regionCodesOf("CA")).toHaveLength(13);
    expect(regionCodesOf("NZ")).toHaveLength(17);
    expect(regionCodesOf("GB")).toBeNull();
    for (const country of Object.keys(REGION_CODES)) expect(isCountryCode(country)).toBe(true);
    expect(regionProblem("AU", "NSW")).toBeNull();
    expect(regionProblem("AU", "New South Wales")).toMatch(/not a state or region of Australia/);
    expect(regionProblem("AU", "nsw")).not.toBeNull();
    expect(regionProblem("GB", "Kent")).toBeNull();
    expect(regionProblem("AU", "")).toBeNull();
  });

  it("checks a postcode against its country's format", () => {
    expect(postcodeProblem("AU", "2500")).toBeNull();
    expect(postcodeProblem("AU", " 2500 ")).toBeNull();
    expect(postcodeProblem("AU", "250")).toBe("A postcode in Australia is 4 digits, like 2000");
    expect(postcodeProblem("US", "90210-1234")).toBeNull();
    expect(postcodeProblem("CA", "m5v 2t6")).toBeNull();
    expect(postcodeProblem("GB", "SW1A 1AA")).toBeNull();
    expect(postcodeProblem("GB", "12345")).not.toBeNull();
    expect(postcodeProblem("HK", "anything")).toBeNull();
    expect(postcodeProblem(null, "anything")).toBeNull();
    expect(postcodeProblem("AU", "x".repeat(21))).toMatch(/at most 20/);
    for (const [country, rule] of Object.entries(POSTCODE_RULES)) {
      expect(isCountryCode(country)).toBe(true);
      expect(rule.pattern.test(rule.example)).toBe(true);
      // Digits-only countries get the number pad: their examples are only digits.
      if (rule.digits) expect(rule.example).toMatch(/^\d+$/);
    }
  });
});

describe("country, region and postcode fields", () => {
  const ID = extId("place");
  const EVENT = `${ID}.event`;
  let admin: ActingUser;
  const ctx = () => context(admin);
  const create = async (values: Record<string, unknown>) =>
    (await invoke("record.create", { object: EVENT, values }, ctx())) as {
      id: string;
      values: Record<string, unknown>;
    };
  const update = (id: string, values: Record<string, unknown>) =>
    invoke("record.update", { object: EVENT, id, values }, ctx());
  const get = async (id: string) =>
    (
      (await invoke("record.get", { object: EVENT, id }, ctx())) as {
        values: Record<string, unknown>;
      }
    ).values;

  /** The event as it was before: its place as text. */
  const before = manifest(ID, {
    objects: {
      event: {
        label: "Event",
        plural: "Events",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          taxCountry: { type: "text", label: "Country (for tax)" },
          taxRegion: { type: "text", label: "State (for tax)" },
          taxPostcode: { type: "text", label: "Postcode (for tax)" },
        },
      },
    },
  });
  /** And as it is now: a country, and a region and postcode of it. */
  const after = manifest(ID, {
    objects: {
      event: {
        label: "Event",
        plural: "Events",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          taxCountry: { type: "country", label: "Country (for tax)" },
          taxRegion: {
            type: "text",
            label: "State (for tax)",
            format: "region",
            countryField: "taxCountry",
          },
          taxPostcode: {
            type: "text",
            label: "Postcode (for tax)",
            format: "postcode",
            countryField: "taxCountry",
          },
        },
      },
    },
  });

  it("keeps what was typed before when a text field becomes a country, and checks it once written", async () => {
    admin = await createUser("admin");
    await reconcile(before);
    const typed = await create({
      name: unique("Camp"),
      taxCountry: "Australia",
      taxRegion: "New South Wales",
      taxPostcode: "250",
    });
    await reconcile(after);
    // Nothing was changed or lost: the values are there to be shown, with a prompt to pick.
    expect(await get(typed.id)).toMatchObject({
      taxCountry: "Australia",
      taxRegion: "New South Wales",
      taxPostcode: "250",
    });
    // Another field still saves around them.
    await update(typed.id, { name: unique("Camp renamed") });
    // Picking the country checks the postcode beside it, and reads the region typed before by
    // its name: "New South Wales" is kept as NSW.
    expect(await refused(update(typed.id, { taxCountry: "AU" }))).toMatch(
      /Postcode \(for tax\): A postcode in Australia is 4 digits, like 2000/,
    );
    await update(typed.id, { taxCountry: "AU", taxPostcode: "2500" });
    expect(await get(typed.id)).toMatchObject({
      taxCountry: "AU",
      taxRegion: "NSW",
      taxPostcode: "2500",
    });
  });

  it("takes only a country's code, and a region and postcode of it", async () => {
    const event = await create({ name: unique("Camp"), taxCountry: "NZ" });
    expect(await refused(update(event.id, { taxCountry: "Austral" }))).toMatch(/Not a country/);
    expect(await refused(update(event.id, { taxCountry: "XX" }))).toMatch(/Not a country/);
    expect(await refused(update(event.id, { taxRegion: "NSW" }))).toMatch(
      /not a state or region of New Zealand/,
    );
    expect(await refused(update(event.id, { taxPostcode: "93000" }))).toMatch(
      /A postcode in New Zealand is 4 digits, like 6011/,
    );
    await update(event.id, { taxRegion: "OTA", taxPostcode: "9300" });
    // A country or a region written by its name, or in small letters, is kept as its code.
    await update(event.id, { taxCountry: "new zealand", taxRegion: "Otago" });
    expect(await get(event.id)).toMatchObject({ taxCountry: "NZ", taxRegion: "OTA" });
    await update(event.id, { taxRegion: "otago" });
    expect((await get(event.id)).taxRegion).toBe("OTA");
    const named = await create({ name: unique("Camp"), taxCountry: "Australia", taxRegion: "nsw" });
    expect(await get(named.id)).toMatchObject({ taxCountry: "AU", taxRegion: "NSW" });
    // Moving it to another country with the old region is refused: the region is the old one's.
    expect(await refused(update(event.id, { taxCountry: "AU" }))).toMatch(/not a state or region/);
    // A country whose regions and postcodes the host has no list for takes what is written.
    await update(event.id, { taxCountry: "GB", taxRegion: "Kent", taxPostcode: "CT1 2EH" });
    expect(await refused(update(event.id, { taxPostcode: "12345" }))).toMatch(
      /postcode in United Kingdom/,
    );
  });

  it("starts a new record in the business's country, once one is set", async () => {
    const unset = await create({ name: unique("Camp") });
    expect((await get(unset.id)).taxCountry ?? null).toBeNull();
    expect(await refused(invoke("settings.update", { country: "XX" }, ctx()))).toMatch(
      /Not a country/,
    );
    await invoke("settings.update", { country: "AU" }, ctx());
    expect(await invoke("settings.get", {}, ctx())).toMatchObject({ country: "AU" });
    const made = await create({ name: unique("Camp"), taxPostcode: "2500" });
    expect(await get(made.id)).toMatchObject({ taxCountry: "AU", taxPostcode: "2500" });
    // Filled in, the country is checked with the postcode as any would be.
    expect(await refused(create({ name: unique("Camp"), taxPostcode: "25000" }))).toMatch(
      /postcode in Australia/,
    );
    // Given, it wins.
    const elsewhere = await create({ name: unique("Camp"), taxCountry: "TH" });
    expect((await get(elsewhere.id)).taxCountry).toBe("TH");
    await invoke("settings.update", { country: null }, ctx());
  });
});

describe("an organisation's address and a person's time zone", () => {
  it("checks an address's country, state and postcode", async () => {
    const admin = await createUser("admin");
    const create = (address: Record<string, unknown>) =>
      invoke(
        "organisation.create",
        { name: unique("Org"), addresses: [{ line1: "1 Crown St", ...address }] },
        context(admin),
      );
    expect(await refused(create({ country: "Austral" }))).toMatch(/Not a country/);
    // A country and a state given by their names are kept as their codes.
    const named = (await create({ country: "Australia", region: "new south wales" })) as {
      addresses: { country: string; region: string }[];
    };
    expect(named.addresses[0]).toMatchObject({ country: "AU", region: "NSW" });
    expect(await refused(create({ country: "AU", region: "Otago" }))).toMatch(
      /not a state or region of Australia/,
    );
    expect(await refused(create({ country: "AU", postalCode: "25000" }))).toMatch(
      /postcode in Australia/,
    );
    const org = (await create({ country: "AU", region: "NSW", postalCode: "2500" })) as {
      addresses: { country: string; region: string; postalCode: string }[];
    };
    expect(org.addresses[0]).toMatchObject({ country: "AU", region: "NSW", postalCode: "2500" });
    // Elsewhere the state is free text.
    await create({ country: "GB", region: "Kent", postalCode: "CT1 2EH" });
  });

  it("takes only a time zone the runtime knows for a person", async () => {
    const admin = await createUser("admin");
    const person = (await invoke(
      "person.create",
      { givenName: "Ada", timezone: "Australia/Sydney" },
      context(admin),
    )) as { id: string; timezone: string };
    expect(person.timezone).toBe("Australia/Sydney");
    expect(
      await refused(invoke("person.update", { id: person.id, timezone: "Sydney" }, context(admin))),
    ).toMatch(/Not a time zone/);
    await invoke("person.update", { id: person.id, timezone: null }, context(admin));
  });
});
