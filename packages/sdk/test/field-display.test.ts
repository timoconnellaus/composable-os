// How a field reads to a person (ADR 0023, amended 2026-11-30; U14 in docs/ui-rules.md): what the
// contract checks of a field's `format` (each fits its own field types) and `internal` (the
// host's own bookkeeping, which no form shows, so it cannot be required).
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function issues(fields: Record<string, unknown>) {
  const ext = defineExtension({
    id: "gym",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        fields: { title: { type: "text", label: "Title" }, ...fields } as never,
      },
    },
  });
  return validateManifest(toManifest(ext))
    .issues.filter((i) => i.path.startsWith("objects.visit.fields."))
    .map((i) => `${i.path}: ${i.message}`);
}

describe("field format", () => {
  it("takes a clock time and a weekday on a number field and an order on a text field", () => {
    expect(
      issues({
        minute: { type: "number", label: "Starts at", format: "timeOfDay", min: 0, max: 1440 },
        weekday: { type: "number", label: "Weekday", format: "weekday" },
        order: { type: "text", label: "Order", format: "order", readOnly: true },
      }),
    ).toEqual([]);
  });

  it("refuses a format on a field type it does not fit", () => {
    expect(
      issues({
        at: { type: "email", label: "At", format: "timeOfDay" },
        before: { type: "text", label: "Before", format: "timeOfDayEnd", readOnly: true },
        day: { type: "text", label: "Day", format: "weekday" },
        order: { type: "number", label: "Order", format: "order" },
      }),
    ).toEqual([
      "objects.visit.fields.at.format: The timeOfDay format is for number or text fields",
      "objects.visit.fields.before.format: The timeOfDayEnd format is for number fields",
      "objects.visit.fields.day.format: The weekday format is for number fields",
      "objects.visit.fields.order.format: The order format is for text fields",
    ]);
  });

  // COS-61: a start time kept as `HH:MM` text (a recurring rule's) is picked and read as a time.
  it("takes a clock time on a text field holding HH:MM", () => {
    expect(
      issues({ at: { type: "text", label: "Starts at", format: "timeOfDay", required: true } }),
    ).toEqual([]);
  });
});

describe("internal fields", () => {
  it("are allowed, read-only or not", () => {
    expect(
      issues({
        key: { type: "text", label: "Key", readOnly: true, internal: true },
        paidFrom: { type: "text", label: "Paid from", internal: true },
      }),
    ).toEqual([]);
  });

  it("cannot be required, since no form asks for them", () => {
    expect(issues({ key: { type: "text", label: "Key", required: true, internal: true } })).toEqual(
      [
        "objects.visit.fields.key.internal: An internal field cannot be required: no form shows it to fill in",
      ],
    );
  });
});

describe("an end-of-day time, another record's id and a kept name", () => {
  it("are taken where they fit", () => {
    expect(
      issues({
        before: { type: "number", label: "Before", format: "timeOfDayEnd", min: 1, max: 1440 },
        copied: { type: "number", label: "Copied", format: "timeOfDayEnd", readOnly: true },
        paidFrom: { type: "text", label: "Paid from", format: "record", refersTo: ["a.b"] },
        why: { type: "text", label: "Why", format: "reason", readOnly: true },
        markedBy: { type: "user", label: "Marked by" },
        markedByName: { type: "text", label: "Marked by", snapshotOf: "markedBy" },
      }),
    ).toEqual([]);
  });

  it("refuse an editable end of day that takes 0, a record without its objects, a kept name of nothing", () => {
    expect(
      issues({
        before: { type: "number", label: "Before", format: "timeOfDayEnd" },
        paidFrom: { type: "text", label: "Paid from", format: "record" },
        other: { type: "text", label: "Other", refersTo: ["a.b"] },
        name: { type: "text", label: "Name", snapshotOf: "nobody" },
      }),
    ).toEqual([
      "objects.visit.fields.before.min: An end-of-day time is an upper bound: give it min 1, so 00:00 (allowing nothing) is refused",
      "objects.visit.fields.paidFrom.refersTo: A record format names the objects its id may be of (refersTo), and only it does",
      "objects.visit.fields.other.refersTo: A record format names the objects its id may be of (refersTo), and only it does",
      'objects.visit.fields.name.snapshotOf: "nobody" is not a user field or a single relation here',
    ]);
  });
});

describe("a country, and a region or postcode of it (ADR 0023, amended 2026-12-01)", () => {
  it("are taken where the region and postcode name a country field of the object", () => {
    expect(
      issues({
        country: { type: "country", label: "Country" },
        state: { type: "text", label: "State", format: "region", countryField: "country" },
        postcode: { type: "text", label: "Postcode", format: "postcode", countryField: "country" },
      }),
    ).toEqual([]);
  });

  it("refuse a region without its country, a country that is not one, and a country field elsewhere", () => {
    expect(
      issues({
        place: { type: "text", label: "Place" },
        state: { type: "text", label: "State", format: "region" },
        postcode: { type: "text", label: "Postcode", format: "postcode", countryField: "place" },
        other: { type: "text", label: "Other", countryField: "place" },
        zip: { type: "number", label: "Zip", format: "postcode", countryField: "place" },
      }),
    ).toEqual([
      "objects.visit.fields.state.countryField: A region or postcode format names the country field it is of (countryField), and only it does",
      'objects.visit.fields.postcode.countryField: "place" is not a country field of this object',
      "objects.visit.fields.other.countryField: A region or postcode format names the country field it is of (countryField), and only it does",
      "objects.visit.fields.zip.format: The postcode format is for text fields",
      'objects.visit.fields.zip.countryField: "place" is not a country field of this object',
    ]);
  });
});

// COS-61: the recurring behaviour still takes a text `time` with the clock-time format, and still
// refuses a rule whose time is not a text field.
describe("a recurring rule's time", () => {
  function recurringIssues(time: Record<string, unknown>) {
    const ext = defineExtension({
      id: "gym",
      version: "1.0.0",
      contractVersion: 1,
      objects: {
        series: {
          label: "Series",
          plural: "Series",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            weekdays: {
              type: "multiSelect",
              label: "Weekdays",
              options: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((value) => ({
                value,
                label: value,
              })),
            },
            time,
            length: { type: "number", label: "Length" },
            firstDate: { type: "date", label: "First date" },
            timezone: { type: "timezone", label: "Time zone" },
          } as never,
          recurring: {
            generates: "klass",
            link: "series",
            rule: {
              weekdays: "weekdays",
              time: "time",
              length: "length",
              from: "firstDate",
              zone: "timezone",
            },
            into: { starts: "startsAt", ends: "endsAt", zone: "timezone" },
            cancel: "cancelled",
          },
        },
        klass: {
          label: "Class",
          plural: "Classes",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            series: { type: "relation", label: "Series", to: "gym.series", readOnly: true },
            startsAt: { type: "datetime", label: "Starts at" },
            endsAt: { type: "datetime", label: "Ends at" },
            timezone: { type: "timezone", label: "Time zone" },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "scheduled", label: "Scheduled" },
                { value: "cancelled", label: "Cancelled" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "scheduled",
            moves: [{ from: "scheduled", to: "cancelled", by: ["staff", "host"], final: true }],
          },
        },
      },
    });
    return validateManifest(toManifest(ext)).issues.map((i) => `${i.path}: ${i.message}`);
  }

  it("takes a text time with the clock-time format", () => {
    expect(
      recurringIssues({ type: "text", label: "Starts at", format: "timeOfDay", required: true }),
    ).toEqual([]);
  });

  it("refuses a time that is not a text field", () => {
    expect(
      recurringIssues({ type: "number", label: "Starts at", format: "timeOfDay", min: 0 }),
    ).toContain(
      'objects.series.recurring.rule.time: "time" must be a text field (HH:MM) of series',
    );
    });
  });
});

// COS-59 (ADR 0460, amended 2026-12-08): a datetime names the time zone field its times are in,
// checked like an automation's zoneField.
describe("a datetime's zone field", () => {
  it("names a timezone field of the same object", () => {
    expect(
      issues({
        home: { type: "timezone", label: "Home zone" },
        away: { type: "timezone", label: "Away zone" },
        startsAt: { type: "datetime", label: "Starts", zoneField: "away" },
      }),
    ).toEqual([]);
  });

  it("refuses a field that is not a timezone field, a missing one, and one on another type", () => {
    expect(
      issues({
        venue: { type: "text", label: "Venue" },
        zone: { type: "timezone", label: "Zone" },
        startsAt: { type: "datetime", label: "Starts", zoneField: "venue" },
        endsAt: { type: "datetime", label: "Ends", zoneField: "nowhere" },
        day: { type: "date", label: "Day", zoneField: "zone" },
      }),
    ).toEqual([
      'objects.visit.fields.startsAt.zoneField: "venue" is not a timezone field of this object',
      'objects.visit.fields.endsAt.zoneField: "nowhere" is not a timezone field of this object',
      "objects.visit.fields.day.zoneField: Only a datetime field names the time zone it is in (zoneField)",
    ]);
  });
});
