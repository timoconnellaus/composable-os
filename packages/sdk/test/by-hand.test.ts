// Making a record by hand (ADR 1050): `byHand` names the job and the few fields asked, and the
// check refuses a form that asks what a person cannot set (the state, a field the host keeps or a
// move fills) or leaves out a required field nothing fills.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, toManifest, validateManifest, z } from "../src/index.ts";

// A tool that makes a pass its own way (ADR 1052): a form it backs maps its fields to this input.
const grant = defineTool({
  description: "Fixture: grants a pass, spending what the holder has.",
  input: z.object({
    kindId: z.string(),
    holderId: z.string().optional(),
    code: z.string().optional(),
  }),
  output: z.object({ passId: z.string() }),
  risk: "write",
  handler: () => ({ passId: "p" }),
});

function pass(byHand: unknown, extra: Record<string, unknown> = {}) {
  return defineExtension({
    id: "door",
    version: "1.0.0",
    contractVersion: 1,
    tools: { grant },
    objects: {
      event: {
        label: "Event",
        plural: "Events",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          event: { type: "relation", label: "Event", to: "door.event", required: true },
        },
      },
      pass: {
        label: "Pass",
        plural: "Passes",
        titleField: "name",
        titleDefault: { from: ["holder", "kind"] },
        fields: {
          name: { type: "text", label: "Name", required: true },
          kind: { type: "relation", label: "Kind", to: "door.kind", required: true },
          event: { type: "relation", label: "Event", to: "door.event", required: true },
          holder: { type: "relation", label: "Holder", to: "person" },
          code: { type: "text", label: "Code", readOnly: true },
          usedAt: { type: "datetime", label: "Used at" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "valid", label: "Valid" },
              { value: "used", label: "Used" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "valid",
          moves: [{ from: "valid", to: "used", by: ["staff"], requires: ["usedAt"] }],
        },
        ...(byHand === undefined ? {} : { byHand }),
        ...extra,
      } as never,
    },
  });
}

const issues = (byHand: unknown, extra: Record<string, unknown> = {}) =>
  validateManifest(toManifest(pass(byHand, extra)))
    .issues.filter((i) => i.path.includes("byHand"))
    .map((i) => `${i.path}: ${i.message}`);

const give = {
  label: "Give a pass",
  help: "A complimentary pass.",
  fields: ["event", "kind", "holder"],
  narrow: { kind: { event: "event" } },
};

describe("making a record by hand (ADR 1050)", () => {
  it("accepts the job, a line for the person and the fields asked, and keeps them", () => {
    expect(issues(give)).toEqual([]);
    expect(toManifest(pass(give)).objects.pass?.byHand).toEqual(give);
    // An object with none is valid: it has no New button.
    expect(issues(undefined)).toEqual([]);
  });

  it("never asks the state, a field the host keeps, or a field a move fills", () => {
    expect(issues({ ...give, fields: [...give.fields, "state", "code", "usedAt"] })).toEqual([
      'objects.pass.byHand.fields.3: "state" is never asked when making one: it holds the state: a new record starts in "valid"',
      'objects.pass.byHand.fields.4: "code" is never asked when making one: it is read-only: the host sets it',
      'objects.pass.byHand.fields.5: "usedAt" is never asked when making one: the move to "used" fills it',
    ]);
  });

  it("refuses a required field left out that nothing fills, but not a title named after relations", () => {
    expect(issues({ ...give, fields: ["kind", "holder"], narrow: undefined })).toEqual([
      'objects.pass.byHand.fields: "event" is required and nothing fills it: ask it, give it a default, or name the record after its relations (titleDefault)',
    ]);
  });

  it("narrows a relation only by a field the form asks, on a field the target has", () => {
    expect(issues({ ...give, narrow: { kind: { venue: "event" } } })).toEqual([
      'objects.pass.byHand.narrow.kind: "venue" is not a field of door.kind',
    ]);
    expect(issues({ ...give, narrow: { holder: { event: "event" } } })).toEqual([
      "objects.pass.byHand.narrow.holder: person is not one of this extension's objects: its fields are unknown here",
    ]);
  });

  it("writes fixed values it does not ask, never one a person cannot set", () => {
    expect(issues({ ...give, set: { holder: "x", code: "y", state: "used" } })).toEqual([
      'objects.pass.byHand.set.holder: "holder" is asked: the form cannot also set it',
      'objects.pass.byHand.set.code: "code" is never set when making one: it is read-only: the host sets it',
      'objects.pass.byHand.set.state: "state" is never set when making one: it holds the state: a new record starts in "valid"',
    ]);
    expect(issues({ ...give, set: { state: "lost" } })).toContain(
      'objects.pass.byHand.set.state: "lost" is not one of state\'s options',
    );
  });

  it("lets a tool make it, mapping each field asked to the tool's input", () => {
    const byTool = {
      label: "Grant a pass",
      fields: ["kind", "holder", "code"],
      tool: {
        name: "grant",
        input: { kind: "kindId", holder: "holderId", code: "code" },
        made: "passId",
      },
    };
    // The tool fills what the host keeps (the code is read-only), and the required event.
    expect(issues(byTool)).toEqual([]);
    expect(
      issues({
        ...byTool,
        fields: ["holder", "state"],
        tool: { ...byTool.tool, input: { holder: "holderId", state: "nope" } },
      }),
    ).toEqual([
      'objects.pass.byHand.fields.1: "state" is never asked when making one: it holds the state: a new record starts in "valid"',
      'objects.pass.byHand.tool.input.state: "nope" is not an input of grant',
      'objects.pass.byHand.tool.input: grant needs "kindId": ask a field for it',
    ]);
    expect(issues({ ...byTool, tool: { ...byTool.tool, name: "sell" } })).toEqual([
      'objects.pass.byHand.tool.name: "sell" is not one of this extension\'s tools',
    ]);
  });

  it("refuses an unknown field and one asked twice", () => {
    expect(issues({ ...give, fields: [...give.fields, "nope", "event"] })).toEqual([
      'objects.pass.byHand.fields.3: "nope" is not a field of pass',
      'objects.pass.byHand.fields.4: "event" is asked twice',
    ]);
  });
});

describe("weekly times asked as rows (ADR 1050, amended 2026-12-17)", () => {
  const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const lesson = (byHand: Record<string, unknown>, options = days) =>
    validateManifest(
      toManifest(
        defineExtension({
          id: "school",
          version: "1.0.0",
          contractVersion: 1,
          tools: { grant },
          objects: {
            lesson: {
              label: "Lesson",
              plural: "Lessons",
              titleField: "name",
              fields: {
                name: { type: "text", label: "Name", required: true },
                on: {
                  type: "multiSelect",
                  label: "Days",
                  required: true,
                  options: options.map((value) => ({ value, label: value })),
                },
                at: { type: "text", label: "Starts", format: "timeOfDay", required: true },
                minutes: { type: "number", label: "Minutes", required: true },
              },
              byHand: { label: "New lesson", fields: ["name", "on", "at", "minutes"], ...byHand },
            } as never,
          },
        }),
      ),
    )
      .issues.filter((i) => i.path.includes("byHand.times"))
      .map((i) => `${i.path}: ${i.message}`);
  const times = { weekdays: "on", time: "at", length: "minutes" };

  it("takes the days, the time and the minutes the form asks", () => {
    expect(lesson({ times })).toEqual([]);
  });

  it("refuses a field the form does not ask or of another kind, and a tool", () => {
    expect(lesson({ times: { weekdays: "at", time: "name", length: "nope" } })).toEqual([
      'objects.lesson.byHand.times.weekdays: "at" must be a multiSelect of the seven days, mon, tue, wed, thu, fri, sat, sun',
      'objects.lesson.byHand.times.time: "name" must be a text field with format "timeOfDay"',
      'objects.lesson.byHand.times.length: "nope" is not a field the form asks',
    ]);
    expect(lesson({ times }, days.slice(0, 5))).toHaveLength(1);
    expect(
      lesson({ times, tool: { name: "grant", input: { name: "kindId" }, made: "passId" } }),
    ).toEqual([
      "objects.lesson.byHand.times: Each row is a record of its own: a form a tool backs has no `times`",
    ]);
  });
});

describe("a region or postcode asked by hand (ADR 0023, note of 2026-12-01)", () => {
  const place = (fields: string[]) =>
    validateManifest(
      toManifest(
        defineExtension({
          id: "camp",
          version: "1.0.0",
          contractVersion: 1,
          objects: {
            event: {
              label: "Event",
              plural: "Events",
              titleField: "name",
              fields: {
                name: { type: "text", label: "Name", required: true },
                country: { type: "country", label: "Country" },
                region: { type: "text", label: "State", format: "region", countryField: "country" },
                postcode: {
                  type: "text",
                  label: "Postcode",
                  format: "postcode",
                  countryField: "country",
                },
              },
              byHand: { label: "New event", fields },
            } as never,
          },
        }),
      ),
    )
      .issues.filter((i) => i.path.includes("byHand"))
      .map((i) => `${i.path}: ${i.message}`);

  it("asks its country too", () => {
    expect(place(["name", "country", "region", "postcode"])).toEqual([]);
    expect(place(["name", "region", "postcode"])).toEqual([
      'objects.event.byHand.fields: "region" is a region of "country": ask "country" too',
      'objects.event.byHand.fields: "postcode" is a postcode of "country": ask "country" too',
    ]);
    // Not asking where it is at all is fine: the country is the business's.
    expect(place(["name"])).toEqual([]);
  });
});
