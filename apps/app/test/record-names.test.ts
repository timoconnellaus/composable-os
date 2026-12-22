// COS-63: an untitled record in the record picker, the board's columns, the automation test's
// picker and the merge dialog has the name record pages give it (its title, else the record it is
// about, else the kind of record), never its id; two choices of one name each say when they were
// added, in the business's time zone.

import type { Principal } from "@composable-os/auth";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import {
  organisationToMergeRecord,
  personToMergeRecord,
} from "../src/components/merge/merge-model.ts";
import {
  ORGANISATION_SEARCH_FIELDS,
  PERSON_SEARCH_FIELDS,
  pickedRecords,
  type RecordHit,
} from "../src/components/record-picker.tsx";
import { relatedChoices } from "../src/components/views/board-choices.ts";
import {
  mergeDetail,
  type NamingInfo,
  namingFields,
  namingRelation,
  recordName,
  withRepeatDetails,
} from "../src/lib/record-names.ts";
import type { FieldInfo } from "../src/lib/schema.ts";
import { runOperation } from "../src/server/operations.ts";
import { rawSql } from "./database.ts";

function field(name: string, fieldType: string, options: Record<string, unknown> | null = null) {
  const info: FieldInfo = {
    name,
    label: name,
    type: fieldType,
    fieldType,
    enumValues: null,
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: null,
    description: null,
    options,
  };
  return info;
}

/** An enrolment: named after its person (`titleDefault`), else its course. */
const enrolment: NamingInfo = {
  label: "Enrolment",
  titleDefaultFrom: ["person"],
  fields: [
    field("title", "text"),
    field("course", "relation", { to: "courses.course" }),
    field("person", "relation", { to: "person" }),
    field("tags", "relation", { to: "tag", many: true }),
  ],
};

// 8 Dec 2026, 12 pm in Sydney (UTC+11).
const when = { zone: "Australia/Sydney", now: new Date("2026-12-08T01:00:00Z") };
const ids = ["rec_01KENROLMENTAAAAAAAAAAAAAA", "rec_01KENROLMENTBBBBBBBBBBBBBB"];

/** What the picker shows of a hit, as text, for checking no id is in it. */
const shown = (hits: { title: string; subtitle: string | null; detail: string | null }[]) =>
  hits.map((h) => [h.title, h.subtitle, h.detail].filter(Boolean).join(" | ")).join("\n");

function hit(id: string, values: Record<string, unknown>, createdAt: string | null): RecordHit {
  return { id, title: null, values, subtitle: null, createdAt };
}

describe("a record's name", () => {
  it("is its title when it has one (1)", () => {
    expect(
      recordName(enrolment, { title: "Term 4 swim", values: { person: "per_1" } }, "Sam"),
    ).toBe("Term 4 swim");
  });

  it("is its person's name when untitled, the titleDefault relation first (2)", () => {
    const record = { title: null, values: { course: "crs_1", person: "per_1" } };
    expect(namingRelation(enrolment, record)).toEqual({ to: "person", id: "per_1" });
    expect(recordName(enrolment, record, "Sam Lee")).toBe("Sam Lee");
    expect(namingFields(enrolment)).toEqual(["person", "course"]);
  });

  it("falls back to its other single relations, never a many relation (2)", () => {
    const record = { title: null, values: { course: "crs_1", tags: "tag_1" } };
    expect(namingRelation(enrolment, record)).toEqual({ to: "courses.course", id: "crs_1" });
  });

  it("is the kind of record with nothing to name it by, never its id (3)", () => {
    const record = { title: "  ", values: {} };
    expect(namingRelation(enrolment, record)).toBeNull();
    expect(recordName(enrolment, record, null)).toBe("Enrolment");
  });
});

describe("the record picker", () => {
  it("names each hit, untitled ones by their person, with no second line when unique (2, 5)", () => {
    const hits = [
      hit(ids[0] ?? "", { person: "per_1" }, "2026-12-02T22:14:00Z"),
      hit(ids[1] ?? "", { person: "per_2" }, "2026-11-28T05:02:00Z"),
    ];
    const picked = pickedRecords(hits, ["Sam Lee", "Ava Chen"], when);
    expect(picked.map((p) => [p.title, p.detail])).toEqual([
      ["Sam Lee", null],
      ["Ava Chen", null],
    ]);
  });

  it("gives two hits of one name each an Added line, in the business's zone (4)", () => {
    const hits = [
      hit(ids[0] ?? "", {}, "2026-12-02T22:14:00Z"),
      hit(ids[1] ?? "", {}, "2026-11-28T05:02:00Z"),
      { ...hit("rec_3", {}, "2026-12-01T00:00:00Z"), title: "Term 4 swim" },
    ];
    const picked = pickedRecords(hits, ["Enrolment", "Enrolment", "Term 4 swim"], when);
    expect(picked.map((p) => [p.title, p.detail])).toEqual([
      ["Enrolment", "Added 3 Dec, 9:14 am"],
      ["Enrolment", "Added 28 Nov, 4:02 pm"],
      ["Term 4 swim", null],
    ]);
  });

  it("says today and yesterday, and the year when it is another (4)", () => {
    const picked = withRepeatDetails(
      [
        { name: "Job", createdAt: "2026-12-07T21:30:00Z" },
        { name: "Job", createdAt: "2026-12-07T03:10:00Z" },
        { name: "Job", createdAt: "2025-12-02T22:14:00Z" },
      ],
      when,
    );
    expect(picked.map((p) => p.detail)).toEqual([
      "Added today, 8:30 am",
      "Added yesterday, 2:10 pm",
      "Added 3 Dec 2025, 9:14 am",
    ]);
  });

  it("never shows a hit's id as its name or detail (11)", () => {
    const hits = ids.map((id) => hit(id, {}, "2026-12-02T22:14:00Z"));
    const text = shown(pickedRecords(hits, ["Enrolment", "Enrolment"], when));
    for (const id of ids) expect(text).not.toContain(id);
  });
});

describe("the board's columns", () => {
  const stages = [
    { id: "stg_1", values: { pipeline: "pip_1" }, createdAt: "2026-12-01T22:00:00Z" },
    { id: "stg_2", values: { pipeline: "pip_1" }, createdAt: "2026-12-04T22:00:00Z" },
    { id: "stg_3", values: { pipeline: "pip_2" }, createdAt: "2026-12-04T22:00:00Z" },
  ];

  it("names related records, and says when added only on repeated labels (6)", () => {
    const choices = relatedChoices(stages, ["Stage", "Stage", "Booked"], null, when);
    expect(choices.map((c) => [c.label, c.detail])).toEqual([
      ["Stage", "Added 2 Dec, 9:00 am"],
      ["Stage", "Added 5 Dec, 9:00 am"],
      ["Booked", null],
    ]);
  });

  it("names them in the grouped form, prefixed by the group (6)", () => {
    const grouped = {
      key: "pipeline",
      groups: [
        { id: "pip_2", title: "Bathroom" },
        { id: "pip_1", title: "Kitchen reno" },
      ],
    };
    const choices = relatedChoices(stages, ["Stage", "Stage", "Stage"], grouped, when);
    expect(choices.map((c) => [c.label, c.detail])).toEqual([
      ["Bathroom: Stage", null],
      ["Kitchen reno: Stage", "Added 2 Dec, 9:00 am"],
      ["Kitchen reno: Stage", "Added 5 Dec, 9:00 am"],
    ]);
  });

  it("never shows a related record's id as a column's label or detail (11)", () => {
    const choices = relatedChoices(stages, ["Stage", "Stage", "Stage"], null, when);
    const text = choices.map((c) => `${c.label} ${c.detail ?? ""}`).join("\n");
    for (const s of stages) expect(text).not.toContain(s.id);
  });
});

describe("the automation test's picker", () => {
  // It lists hits through the same naming as the record picker (test-dialog.tsx).
  it("names untitled records and dates only repeated names (7, 11)", () => {
    const hits = [
      hit("job_1", {}, "2026-12-07T21:30:00Z"),
      hit("job_2", {}, "2026-12-07T03:10:00Z"),
      { ...hit("job_3", {}, null), title: "42 Smith St" },
    ];
    const picked = pickedRecords(hits, ["Job", "Job", "42 Smith St"], when);
    expect(picked.map((p) => [p.title, p.detail])).toEqual([
      ["Job", "Added today, 8:30 am"],
      ["Job", "Added yesterday, 2:10 pm"],
      ["42 Smith St", null],
    ]);
    const text = shown(picked);
    for (const id of ["job_1", "job_2", "job_3"]) expect(text).not.toContain(id);
  });
});

describe("the merge dialog", () => {
  const base = {
    id: "per_01KPERSONAAAAAAAAAAAAAAAAA",
    displayName: "Sam Lee",
    givenName: null,
    familyName: null,
    location: null,
    timezone: null,
    ownerId: null,
    description: null,
    emails: [],
    phones: [],
    socialProfiles: [],
    tags: [],
    primaryAffiliation: null,
    createdAt: "2026-12-02T22:14:00Z",
    updatedAt: "2026-12-08T00:30:00Z",
  };
  const person = (over: Record<string, unknown> = {}) =>
    personToMergeRecord({ ...base, ...over } as unknown as Parameters<
      typeof personToMergeRecord
    >[0]);

  it("shows a subtitle when there is one (8)", () => {
    const record = person({ emails: [{ email: "sam@example.com", primary: true }] });
    expect(mergeDetail(record, when)).toBe("sam@example.com");
  });

  it("otherwise shows when it was added and last changed, never the id (8, 11)", () => {
    const record = person();
    expect(mergeDetail(record, when)).toBe("Added 3 Dec · last changed today");
    expect(mergeDetail(record, when)).not.toContain(record.id);
    expect(
      mergeDetail(
        { ...record, createdAt: "2026-11-28T05:02:00Z", updatedAt: "2026-12-01T01:00:00Z" },
        when,
      ),
    ).toBe("Added 28 Nov · last changed 1 Dec");
  });

  it("names the record in its Keep label, never an empty title or its id (9)", () => {
    expect(person().title).toBe("Sam Lee");
    expect(person({ displayName: "" }).title).toBe("Person");
    const org = organisationToMergeRecord({
      id: "org_01KORGAAAAAAAAAAAAAAAAAAAA",
      name: " ",
      website: null,
      industry: null,
      parentId: null,
      ownerId: null,
      description: null,
      domains: [],
      addresses: [],
      tags: [],
      createdAt: "2026-12-02T22:14:00Z",
      updatedAt: "2026-12-02T22:14:00Z",
    } as unknown as Parameters<typeof organisationToMergeRecord>[0]);
    expect(org.title).toBe("Organisation");
    expect(mergeDetail(org, when)).not.toContain(org.id);
  });
});

describe("searching people and organisations in the picker", () => {
  const admin: Principal = {
    userId: "usr_01JC0000000000000000000063",
    email: "admin63@example.com",
    name: "Admin",
    roles: [],
  };

  it("reads when each hit was added, so repeated names can be told apart (4, 10)", async () => {
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'admin')",
      admin.userId,
      admin.name,
      admin.email,
      now,
      now,
    );
    for (const input of [{ displayName: "Sam Lee" }, { displayName: "Sam Lee" }]) {
      expect((await runOperation(env, admin, { name: "person.create", input })).ok).toBe(true);
    }
    const org = await runOperation(env, admin, {
      name: "organisation.create",
      input: { name: "Lee Plumbing" },
    });
    expect(org.ok).toBe(true);

    const people = await runOperation(env, admin, {
      name: "person.list",
      input: {
        filter: { field: "displayName", op: "contains", value: "Sam" },
        fields: PERSON_SEARCH_FIELDS,
      },
    });
    expect(people.ok).toBe(true);
    if (!people.ok) return;
    const items = (people.data as { items: { createdAt?: string }[] }).items;
    expect(items).toHaveLength(2);
    for (const item of items) expect(item.createdAt).toMatch(/^\d{4}-/);

    const orgs = await runOperation(env, admin, {
      name: "organisation.list",
      input: {
        filter: { field: "name", op: "contains", value: "Lee" },
        fields: ORGANISATION_SEARCH_FIELDS,
      },
    });
    expect(orgs.ok).toBe(true);
    if (!orgs.ok) return;
    const found = (orgs.data as { items: { createdAt?: string }[] }).items;
    expect(found[0]?.createdAt).toMatch(/^\d{4}-/);
  });
});
