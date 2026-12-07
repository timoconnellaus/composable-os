// COS-59: on the generic record form and the record page a date-and-time is entered and shown in
// the record's own zone, else the business's, never the device's. The brief's agreed examples,
// with the business in Australia/Sydney, run with the device in each of three zones. In Node, not
// workerd, because workerd's clock is always UTC.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { formatDateTime } from "../src/lib/format.ts";
import {
  inputIn,
  keepClockTimes,
  momentFromInput,
  zoneFieldOf,
  zoneOfValue,
  zoneWords,
} from "../src/lib/record-zone.ts";
import type { FieldInfo } from "../src/lib/schema.ts";

const original = process.env.TZ;
afterAll(() => {
  process.env.TZ = original;
});

const SYDNEY = "Australia/Sydney";
const BANGKOK = "Asia/Bangkok";

function field(name: string, type: string, options: Record<string, unknown> | null = null) {
  return {
    name,
    label: name,
    type,
    fieldType: type,
    enumValues: null,
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: "ticketing",
    description: null,
    options,
  } satisfies FieldInfo;
}

const startsAt = field("startsAt", "datetime");
const endsAt = field("endsAt", "datetime");
const event = [field("name", "text"), startsAt, endsAt, field("timezone", "timezone")];

// Example 8: the device's zone no longer matters. Each zone runs every example below.
for (const device of ["America/Los_Angeles", SYDNEY, "UTC"]) {
  describe(`with the device in ${device}`, () => {
    beforeEach(() => {
      process.env.TZ = device;
    });

    /** What the form stores for an input on a record of `fields` with `values`. */
    const stored = (
      fields: FieldInfo[],
      dt: FieldInfo,
      values: Record<string, unknown>,
      input: string,
      fallback = SYDNEY,
    ) => {
      const zoneField = zoneFieldOf(fields, dt);
      const zone = zoneField ? zoneOfValue(values[zoneField], fallback) : SYDNEY;
      return momentFromInput(input, zone ?? SYDNEY);
    };

    it("runs with the device in that zone", () => {
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(device);
    });

    it("1. a record with its own zone: 06:30 in Bangkok is stored as 23:30 UTC the day before", () => {
      expect(stored(event, startsAt, { timezone: BANGKOK }, "2027-03-02T06:30")).toBe(
        "2027-03-01T23:30:00.000Z",
      );
    });

    it("2. it reads back the same on the form and the record page", () => {
      expect(inputIn("2027-03-01T23:30:00.000Z", BANGKOK)).toBe("2027-03-02T06:30");
      expect(formatDateTime("2027-03-01T23:30:00.000Z", BANGKOK)).toBe("2 Mar 2027, 6:30 am");
    });

    it("3. a record with no zone field is in the business's zone", () => {
      const plain = [field("title", "text"), field("at", "datetime")];
      expect(stored(plain, plain[1] as FieldInfo, {}, "2027-03-02T09:00")).toBe(
        "2027-03-01T22:00:00.000Z",
      );
    });

    it("4. a record whose zone is empty uses the business's zone, or its location's", () => {
      expect(stored(event, startsAt, { timezone: null }, "2027-03-02T09:00")).toBe(
        "2027-03-01T22:00:00.000Z",
      );
      expect(stored(event, startsAt, { timezone: "" }, "2027-03-02T09:00")).toBe(
        "2027-03-01T22:00:00.000Z",
      );
      // A located record's empty zone is its location's (ADR 0911): a studio in Perth.
      expect(
        stored(event, startsAt, { timezone: null }, "2027-03-02T09:00", "Australia/Perth"),
      ).toBe("2027-03-02T01:00:00.000Z");
    });

    it("5. which zone field: the only one, none, or the one the datetime names", () => {
      expect(zoneFieldOf(event, startsAt)).toBe("timezone");
      expect(zoneFieldOf([field("at", "datetime")], field("at", "datetime"))).toBeNull();
      const two = [field("home", "timezone"), field("away", "timezone")];
      const at = field("at", "datetime");
      expect(zoneFieldOf([...two, at], at)).toBeNull();
      const named = field("at", "datetime", { zoneField: "away" });
      expect(zoneFieldOf([...two, named], named)).toBe("away");
      expect(
        stored(
          [...two, named],
          named,
          { home: "Australia/Perth", away: BANGKOK },
          "2027-03-02T06:30",
        ),
      ).toBe("2027-03-01T23:30:00.000Z");
      // Two zones and none named: the business's.
      expect(stored([...two, at], at, { home: BANGKOK, away: BANGKOK }, "2027-03-02T09:00")).toBe(
        "2027-03-01T22:00:00.000Z",
      );
    });

    it("6. changing the zone keeps the clock time", () => {
      const values = {
        timezone: BANGKOK,
        startsAt: "2027-03-01T23:30:00.000Z",
        endsAt: null,
        name: "Camp",
      };
      const kept = keepClockTimes(event, values, "timezone", "Australia/Perth", SYDNEY);
      // 06:30 in Perth (UTC+8).
      expect(kept).toEqual({ startsAt: "2027-03-01T22:30:00.000Z" });
      expect(inputIn(kept.startsAt, "Australia/Perth")).toBe("2027-03-02T06:30");
      // Cleared, the zone is the business's: still 06:30, now in Sydney.
      expect(keepClockTimes(event, values, "timezone", null, SYDNEY)).toEqual({
        startsAt: "2027-03-01T19:30:00.000Z",
      });
      expect(keepClockTimes(event, values, "timezone", BANGKOK, SYDNEY)).toEqual({});
    });

    it("7. the zone is said by its place", () => {
      expect(zoneWords(BANGKOK)).toBe("Bangkok time");
      expect(zoneWords("America/Los_Angeles")).toBe("Los Angeles time");
      expect(zoneWords("UTC")).toBe("UTC time");
    });

    it("9. daylight saving: Sydney either side of its end on 4 April 2027", () => {
      const plain = [field("at", "datetime")];
      const at = plain[0] as FieldInfo;
      expect(stored(plain, at, {}, "2027-04-04T09:00")).toBe("2027-04-03T23:00:00.000Z");
      expect(stored(plain, at, {}, "2027-04-03T09:00")).toBe("2027-04-02T22:00:00.000Z");
    });

    it("10. clearing stores null", () => {
      expect(momentFromInput("", BANGKOK)).toBeNull();
      expect(inputIn(null, BANGKOK)).toBe("");
    });
  });
}
