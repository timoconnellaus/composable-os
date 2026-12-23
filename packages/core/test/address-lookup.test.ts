// ADR 1690: the address lookup. Against the real host and database:
//   - the fake provider answers staff, a customer's page and the public, and a pick gives the
//     parts in the stored shape;
//   - a host with no lookup, a provider that cannot answer and a caller over a limit all get an
//     empty answer with a status, never an error;
//   - Google is never asked without the per-caller limit bound;
//   - the day's limit holds, callers from outside get half of it, and the admins are told once;
//   - what Google is sent (the key in a header, the session, the field mask) and nothing else;
//   - Google's parts become the stored shape, with the host's region and country codes.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type AddressLookup,
  fakeAddressProvider,
  GOOGLE_AUTOCOMPLETE_URL,
  googleAddressProvider,
  memoryRateLimit,
  partsFromGoogle,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser } from "./helpers.ts";
import { outside, PUBLIC, run } from "./order-fixtures.ts";

const SESSION = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
const fake = (over: Partial<AddressLookup> = {}): AddressLookup => ({
  provider: fakeAddressProvider(),
  limit: memoryRateLimit(1000),
  costs: false,
  dailyLimit: 1000,
  ...over,
});

interface Suggested {
  status: string;
  suggestions: { id: string; main: string; detail: string }[];
  attribution: string | null;
}
interface Picked {
  status: string;
  address: Record<string, string | null> | null;
}

let admin: ActingUser;
beforeAll(async () => {
  admin = await createUser("admin");
});
beforeEach(async () => {
  await rawSql.run("DELETE FROM core_address_lookup_day");
});

const suggest = (input: string, ctx: Parameters<typeof run>[2]) =>
  run<Suggested>("address.suggest", { input, session: SESSION }, ctx);

describe("address.suggest and address.pick", () => {
  it("suggests to staff and gives a picked address's parts in the stored shape", async () => {
    const ctx = context(admin, { addresses: fake() });
    const found = await suggest("12 smith", ctx);
    expect(found.status).toBe("ok");
    expect(found.suggestions.map((s) => s.main)).toEqual([
      "12 Smith Street",
      "Unit 5, 12 Smith Road",
    ]);
    const picked = await run<Picked>(
      "address.pick",
      { id: found.suggestions[0]?.id, session: SESSION },
      ctx,
    );
    expect(picked).toEqual({
      status: "ok",
      address: {
        line1: "12 Smith Street",
        line2: null,
        city: "Richmond",
        region: "VIC",
        postalCode: "3121",
        country: "AU",
      },
    });
  });

  it("answers the public, looking only in the countries asked for", async () => {
    const ctx = outside(PUBLIC, { addresses: fake(), clientAddress: { key: "k1", shared: false } });
    const found = await run<Suggested>(
      "address.suggest",
      { input: "baker street", session: SESSION, countries: ["gb"] },
      ctx,
    );
    expect(found.suggestions.map((s) => s.main)).toEqual(["221B Baker Street"]);
    const none = await run<Suggested>(
      "address.suggest",
      { input: "baker street", session: SESSION, countries: ["AU"] },
      ctx,
    );
    expect(none).toEqual({ status: "ok", suggestions: [], attribution: null });
  });

  it("says off on a host with no lookup, and unavailable when the provider cannot answer", async () => {
    expect(await suggest("12 smith", context(admin))).toEqual({
      status: "off",
      suggestions: [],
      attribution: null,
    });
    const ctx = context(admin, { addresses: fake() });
    expect((await suggest("down the road", ctx)).status).toBe("unavailable");
    expect(
      await run<Picked>("address.pick", { id: "not-one-of-ours", session: SESSION }, ctx),
    ).toEqual({
      status: "unavailable",
      address: null,
    });
  });

  it("never asks a provider that costs money without the per-caller limit", async () => {
    let asked = 0;
    const provider = googleAddressProvider("key", async () => {
      asked++;
      return Response.json({ suggestions: [] });
    });
    const ctx = context(admin, {
      addresses: { provider, costs: true, dailyLimit: 1000, limit: undefined },
    });
    expect((await suggest("12 smith", ctx)).status).toBe("off");
    expect(asked).toBe(0);
  });

  it("limits each caller, apart from the others", async () => {
    const limit = memoryRateLimit(2);
    const one = outside(PUBLIC, {
      addresses: fake({ limit }),
      clientAddress: { key: "one", shared: false },
    });
    const two = outside(PUBLIC, {
      addresses: fake({ limit }),
      clientAddress: { key: "two", shared: false },
    });
    expect((await suggest("12 smith", one)).status).toBe("ok");
    expect((await suggest("12 smith", one)).status).toBe("ok");
    expect((await suggest("12 smith", one)).status).toBe("limited");
    expect((await suggest("12 smith", two)).status).toBe("ok");
    expect((await suggest("12 smith", context(admin, { addresses: fake({ limit }) }))).status).toBe(
      "ok",
    );
  });

  it("holds the day's limit, gives outside callers half, and tells the admins once", async () => {
    const lookup = fake({ dailyLimit: 4 });
    const visitor = outside(PUBLIC, {
      addresses: lookup,
      clientAddress: { key: "v", shared: false },
    });
    const staff = context(admin, { addresses: lookup });
    expect((await suggest("12 smith", visitor)).status).toBe("ok");
    expect((await suggest("12 smith", visitor)).status).toBe("ok");
    // The visitor's half is used; staff still have theirs.
    expect((await suggest("12 smith", visitor)).status).toBe("limited");
    expect((await suggest("12 smith", staff)).status).toBe("ok");
    expect((await suggest("12 smith", staff)).status).toBe("ok");
    expect((await suggest("12 smith", staff)).status).toBe("limited");
    expect((await suggest("12 smith", staff)).status).toBe("limited");
    const notices = await rawSql.all<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE title = ?",
      "Address suggestions are off until tomorrow",
    );
    expect(Number(notices[0]?.n)).toBeGreaterThan(0);
    const outsideNotices = await rawSql.all<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE title = ?",
      "Address suggestions are off for customers until tomorrow",
    );
    expect(Number(outsideNotices[0]?.n)).toBeGreaterThan(0);
  });

  it("refuses input that is not an address being typed", async () => {
    const ctx = context(admin, { addresses: fake() });
    await expect(suggest("ab", ctx)).rejects.toThrow();
    await expect(
      run("address.suggest", { input: "12 smith", session: "has spaces & things" }, ctx),
    ).rejects.toThrow();
    await expect(
      run("address.pick", { id: "../v1/other?x=1", session: SESSION }, ctx),
    ).rejects.toThrow();
  });
});

describe("the Google provider", () => {
  it("sends the key in a header, the session and a field mask, and reads the suggestions", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const provider = googleAddressProvider("the-key", async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      if (String(url) === GOOGLE_AUTOCOMPLETE_URL) {
        return Response.json({
          suggestions: [
            {
              placePrediction: {
                placeId: "ChIJ_abc-123",
                text: { text: "12 Smith St, Richmond VIC, Australia" },
                structuredFormat: {
                  mainText: { text: "12 Smith St" },
                  secondaryText: { text: "Richmond VIC, Australia" },
                },
              },
            },
            { queryPrediction: { text: { text: "smith" } } },
          ],
        });
      }
      return Response.json({
        addressComponents: [
          { longText: "5", shortText: "5", types: ["subpremise"] },
          { longText: "12", shortText: "12", types: ["street_number"] },
          { longText: "Smith Street", shortText: "Smith St", types: ["route"] },
          { longText: "Richmond", shortText: "Richmond", types: ["locality", "political"] },
          {
            longText: "Victoria",
            shortText: "VIC",
            types: ["administrative_area_level_1", "political"],
          },
          { longText: "Australia", shortText: "AU", types: ["country", "political"] },
          { longText: "3121", shortText: "3121", types: ["postal_code"] },
        ],
      });
    });
    const found = await provider.suggest({
      input: "12 smith",
      session: SESSION,
      countries: ["AU"],
    });
    expect(found).toEqual([
      { id: "ChIJ_abc-123", main: "12 Smith St", detail: "Richmond VIC, Australia" },
    ]);
    const first = calls[0];
    const headers = first?.init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("the-key");
    expect(headers["x-goog-fieldmask"]).toContain("suggestions.placePrediction.placeId");
    expect(first?.url).not.toContain("the-key");
    expect(JSON.parse(String(first?.init.body))).toEqual({
      input: "12 smith",
      sessionToken: SESSION,
      includedPrimaryTypes: ["street_address", "premise", "subpremise", "route"],
      includedRegionCodes: ["au"],
    });

    const parts = await provider.pick("ChIJ_abc-123", SESSION);
    expect(parts).toEqual({
      line1: "12 Smith Street",
      line2: "5",
      city: "Richmond",
      region: "VIC",
      postalCode: "3121",
      country: "AU",
    });
    const second = calls[1];
    expect(second?.url).toBe(
      `https://places.googleapis.com/v1/places/ChIJ_abc-123?sessionToken=${SESSION}`,
    );
    expect(((second?.init.headers ?? {}) as Record<string, string>)["x-goog-fieldmask"]).toBe(
      "addressComponents",
    );
  });

  it("answers null, never throws, when Google refuses, is down or answers oddly", async () => {
    const refused = googleAddressProvider("k", async () => new Response("no", { status: 403 }));
    expect(
      await refused.suggest({ input: "12 smith", session: SESSION, countries: [] }),
    ).toBeNull();
    expect(await refused.pick("ChIJ_abc", SESSION)).toBeNull();
    const down = googleAddressProvider("k", async () => {
      throw new Error("network");
    });
    expect(await down.suggest({ input: "12 smith", session: SESSION, countries: [] })).toBeNull();
    const odd = googleAddressProvider("k", async () => Response.json({ suggestions: "none" }));
    expect(await odd.suggest({ input: "12 smith", session: SESSION, countries: [] })).toBeNull();
    // A place id that could reach another path is never sent.
    let asked = 0;
    const counting = googleAddressProvider("k", async () => {
      asked++;
      return Response.json({});
    });
    expect(await counting.pick("../other", SESSION)).toBeNull();
    expect(asked).toBe(0);
  });

  it("reads parts where a country has no region list, and a town named another way", () => {
    expect(
      partsFromGoogle([
        { longText: "221B", shortText: "221B", types: ["street_number"] },
        { longText: "Baker Street", shortText: "Baker St", types: ["route"] },
        { longText: "London", shortText: "London", types: ["postal_town"] },
        { longText: "England", shortText: "England", types: ["administrative_area_level_1"] },
        { longText: "United Kingdom", shortText: "GB", types: ["country"] },
        { longText: "NW1 6XE", shortText: "NW1 6XE", types: ["postal_code"] },
      ]),
    ).toEqual({
      line1: "221B Baker Street",
      line2: null,
      city: "London",
      region: "England",
      postalCode: "NW1 6XE",
      country: "GB",
    });
    expect(partsFromGoogle([])).toBeNull();
    expect(partsFromGoogle("nothing")).toBeNull();
  });
});
