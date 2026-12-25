// What a line about a record says (ADR 1870): `brief` names a number, the next appointment with
// who goes, and the record it is about; `numbered` is a field the host fills. The check refuses one
// that names a field or an object that is not there or is of another kind.
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

const NUMBER = { type: "text", label: "Number", readOnly: true, numbered: { prefix: "J-" } };
const NEXT = {
  object: "work.visit",
  by: "job",
  starts: "starts",
  states: ["booked"],
  who: { object: "work.place", by: "visit", user: "staff" },
};

function issues(brief: unknown, number: unknown = NUMBER) {
  const text = { type: "text", label: "Name", required: true };
  const extension = defineExtension({
    id: "work",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      job: {
        label: "Job",
        plural: "Jobs",
        titleField: "name",
        fields: {
          name: text,
          number,
          parent: { type: "relation", label: "Parent", to: "work.job" },
        },
        brief,
      },
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: {
          name: text,
          job: { type: "relation", label: "Job", to: "work.job" },
          starts: { type: "datetime", label: "Starts" },
          state: {
            type: "select",
            label: "State",
            default: "booked",
            options: [
              { value: "booked", label: "Booked" },
              { value: "done", label: "Done" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [{ from: "booked", to: "done", by: ["staff"] }],
        },
      },
      place: {
        label: "Place",
        plural: "Places",
        titleField: "name",
        fields: {
          name: text,
          visit: { type: "relation", label: "Visit", to: "work.visit" },
          staff: { type: "user", label: "Staff" },
        },
      },
    },
  } as never);
  const result = validateManifest(toManifest(extension));
  return result.issues.map((i) => i.path);
}

describe("an object's brief", () => {
  it("passes when everything it names is there", () => {
    expect(issues({ number: "number", next: NEXT, about: ["parent"] })).toEqual([]);
  });

  it("refuses a field of another kind, an object of another pack and a state that is not one", () => {
    expect(issues({ number: "parent" })).toEqual(["objects.job.brief.number"]);
    expect(issues({ about: ["name"] })).toEqual(["objects.job.brief.about.0"]);
    expect(issues({ next: { ...NEXT, object: "other.visit" } })).toEqual([
      "objects.job.brief.next.object",
    ]);
    expect(
      issues({
        next: {
          ...NEXT,
          by: "name",
          starts: "name",
          zone: "name",
          states: ["gone"],
          who: { ...NEXT.who, by: "staff", user: "visit", lead: "name" },
        },
      }),
    ).toEqual([
      "objects.job.brief.next.by",
      "objects.job.brief.next.starts",
      "objects.job.brief.next.zone",
      "objects.job.brief.next.states.0",
      "objects.job.brief.next.who.by",
      "objects.job.brief.next.who.user",
      "objects.job.brief.next.who.lead",
    ]);
  });

  it("numbers only a read-only text field with nothing else to fill it", () => {
    const at = ["objects.job.fields.number.numbered"];
    expect(issues(undefined, { ...NUMBER, readOnly: false })).toEqual(at);
    expect(issues(undefined, { ...NUMBER, type: "number" })).toEqual(at);
    expect(issues(undefined, { ...NUMBER, default: "J-1" })).toEqual(at);
  });

  it("does not number a field added to another object", () => {
    const extension = defineExtension({
      id: "work",
      version: "1.0.0",
      contractVersion: 1,
      fields: { person: { number: NUMBER } },
    } as never);
    const result = validateManifest(toManifest(extension));
    expect(result.issues.map((i) => i.path)).toEqual(["fields.person.number"]);
  });
});
