// Stage 104 piece S3 (ADR 1471): the blanks a pack declares for a message, as the contract checks
// them, and how a blank's value is written.
//   - a declaration that names a field of the pack's own record passes;
//   - each refusal says its path and its reason: an object that is not the pack's, a field that
//     does not exist or leaves the pack, a field of a refused type (an email, a phone), a format
//     the field cannot be written as, money with no currency, a label that is not words, two
//     blanks with one label, a label that is one of the host's details, no Person to belong to,
//     a party role the object does not declare, more than 24 blanks;
//   - a value is written by the display helpers, and one holding a link, a phone number or a
//     brace is refused.
import { describe, expect, it } from "vitest";
import {
  MESSAGE_BLANKS_MAX,
  messageBlankKey,
  messageBlankValue,
  validateManifest,
} from "../src/index.ts";

function check(messageBlanks: unknown, visitExtra: Record<string, unknown> = {}) {
  return validateManifest({
    id: "trade",
    version: "1.0.0",
    contractVersion: 1,
    permissions: { modules: ["ops"] },
    objects: {
      site: {
        label: "Site",
        plural: "Sites",
        titleField: "suburb",
        fields: { suburb: { type: "text", label: "Suburb" } },
      },
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        parties: { roles: [{ value: "tenant", label: "Tenant" }] },
        fields: {
          title: { type: "text", label: "Title" },
          startsAt: { type: "datetime", label: "Starts" },
          zone: { type: "text", label: "Time zone" },
          price: { type: "number", label: "Price" },
          currency: { type: "text", label: "Currency" },
          contactEmail: { type: "email", label: "Email" },
          contactPhone: { type: "phone", label: "Phone" },
          site: { type: "relation", label: "Site", to: "trade.site" },
          person: { type: "relation", label: "Person", to: "person" },
          ...visitExtra,
        },
      },
    },
    messageBlanks,
  });
}

const issuesOf = (messageBlanks: unknown) =>
  check(messageBlanks).issues.map((issue) => `${issue.path}: ${issue.message}`);

const good = {
  visit: {
    label: "The visit",
    person: "person",
    parties: ["tenant"],
    blanks: {
      day: { label: "Day of the visit", field: "startsAt", format: "date", zone: "zone" },
      what: { label: "What needs fixing", field: "title", max: 80 },
      suburb: { label: "Suburb", field: "site.suburb" },
      price: { label: "Quoted price", field: "price", format: "money", currency: "currency" },
    },
  },
};

describe("the declaration", () => {
  it("passes when each blank is a field of the pack's own record", () => {
    const result = check(good);
    expect(result.issues).toEqual([]);
    expect(result.manifest?.messageBlanks?.visit?.blanks.day?.label).toBe("Day of the visit");
  });

  it("refuses an object that is not the pack's", () => {
    expect(issuesOf({ person: { blanks: { n: { label: "Name", field: "displayName" } } } })).toEqual(
      ['messageBlanks.person: "person" is not an object of this extension'],
    );
  });

  const blank = (spec: Record<string, unknown>) =>
    issuesOf({ visit: { person: "person", blanks: { b: spec } } });

  it("refuses a field that does not exist, and a path that leaves the pack", () => {
    expect(blank({ label: "Gone", field: "nope" })).toEqual([
      "messageBlanks.visit.blanks.b.field: nope is not a field",
    ]);
    expect(blank({ label: "Their name", field: "person.displayName" })).toEqual([
      "messageBlanks.visit.blanks.b.field: person is not a relation to one of this extension's objects",
    ]);
  });

  it("refuses a field that holds an email address or a phone number", () => {
    expect(blank({ label: "Email", field: "contactEmail" })).toEqual([
      "messageBlanks.visit.blanks.b.format: A email field cannot be written as text",
    ]);
    expect(blank({ label: "Phone", field: "contactPhone" })).toEqual([
      "messageBlanks.visit.blanks.b.format: A phone field cannot be written as text",
    ]);
  });

  it("refuses a format the field cannot be written as, and money with no currency", () => {
    expect(blank({ label: "Day", field: "title", format: "date" })).toEqual([
      "messageBlanks.visit.blanks.b.format: A text field cannot be written as date",
    ]);
    expect(blank({ label: "Price", field: "price", format: "money" })).toEqual([
      "messageBlanks.visit.blanks.b.currency: money needs currency",
    ]);
  });

  it("refuses a label that is not words, a host detail's words, and one label twice", () => {
    expect(blank({ label: "Day (visit)", field: "title" })).toEqual([
      "messageBlanks.visit.blanks.b.label: A label is letters and spaces, at most 40, starting with a letter",
    ]);
    expect(blank({ label: "First name", field: "title" })).toEqual([
      'messageBlanks.visit.blanks.b.label: "First name" is one of the host\'s own details',
    ]);
    expect(
      issuesOf({
        visit: {
          person: "person",
          blanks: {
            a: { label: "The day", field: "title" },
            b: { label: "the  Day", field: "title" },
          },
        },
      }),
    ).toEqual(['messageBlanks.visit.blanks.b.label: "the  Day" is also the label of a']);
  });

  it("refuses a record that belongs to nobody, and a party role the object does not declare", () => {
    expect(issuesOf({ visit: { blanks: { a: { label: "What", field: "title" } } } })).toEqual([
      "messageBlanks.visit.person: Name the relation that holds the Person a record belongs to, or the party roles",
    ]);
    expect(
      issuesOf({ visit: { person: "site", blanks: { a: { label: "What", field: "title" } } } }),
    ).toEqual(['messageBlanks.visit.person: "site" must be a relation to one person']);
    expect(
      issuesOf({
        visit: { parties: ["landlord"], blanks: { a: { label: "What", field: "title" } } },
      }),
    ).toEqual(['messageBlanks.visit.parties.0: "landlord" is not a party role visit declares']);
  });

  it(`refuses more than ${MESSAGE_BLANKS_MAX} blanks on one object`, () => {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const blanks = Object.fromEntries(
      [...letters].map((letter) => [letter, { label: `Blank ${letter}`, field: "title" }]),
    );
    expect(issuesOf({ visit: { person: "person", blanks } })).toEqual([
      `messageBlanks.visit.blanks: At most ${MESSAGE_BLANKS_MAX} blanks on one object`,
    ]);
  });
});

describe("how a blank is written", () => {
  it("is its label in lower case, single spaces", () => {
    expect(messageBlankKey(" Day of  the visit ")).toBe("day of the visit");
  });

  it("writes a day, a time and an amount as every screen does", () => {
    expect(
      messageBlankValue(
        { label: "Day", field: "startsAt", format: "date" },
        { value: "2026-12-09T21:00:00.000Z", zone: "Australia/Sydney" },
      ),
    ).toEqual({ value: "Thursday 10 December" });
    expect(
      messageBlankValue(
        { label: "Price", field: "price", format: "money", currency: "currency" },
        { value: 12_500, currency: "aud" },
      ),
    ).toEqual({ value: "$125.00" });
  });

  it("has nothing to put in for an empty field", () => {
    for (const value of [null, undefined, "", "   "]) {
      expect(messageBlankValue({ label: "What", field: "title" }, { value })).toEqual({
        problem: "it is empty",
      });
    }
  });

  it("refuses a value that holds a link, a phone number, a line break or a brace", () => {
    const what = { label: "What", field: "title" };
    expect(messageBlankValue(what, { value: "see www.example.com" })).toEqual({
      problem: "it holds a link, an address or markup",
    });
    expect(messageBlankValue(what, { value: "call 0412 345 678" })).toEqual({
      problem: "it holds a phone number or a messaging handle",
    });
    expect(messageBlankValue(what, { value: "one\ntwo" })).toEqual({
      problem: "it holds a line break or hidden character",
    });
    expect(messageBlankValue(what, { value: "{first name}" })).toEqual({
      problem: "it holds a brace",
    });
    expect(messageBlankValue({ ...what, max: 5 }, { value: "too long" })).toEqual({
      problem: "it is longer than 5 characters",
    });
  });
});
