// A day the host writes or weighs on a record is the business's (ADR 1745): the closed date a
// stage sets when it is a plain date, and the last day of access from a source whose `until` is
// one. In Sydney the day in UTC is yesterday until ten or eleven in the morning; behind UTC it is
// tomorrow from the evening on.
import { jsonColumnOf } from "@composable-os/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, getObject, holdsAccess, invoke, invokeByName } from "../src/index.ts";
import { accessManifest, member } from "./access-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const PIPE = extId("bd");
const ACCESS = extId("bda");

let admin: ActingUser;
let zoneBefore: string | null = null;

const setZone = (zone: string) =>
  rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    JSON.stringify(zone),
  );

const create = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object, values }, context(admin))).id;

/** The zone, a moment, and the day it is there. */
const MOMENTS = [
  {
    name: "Sydney, summer, 10:30 am",
    zone: "Australia/Sydney",
    now: "2026-01-14T23:30:00.000Z",
    day: "2026-01-15",
  },
  {
    name: "Sydney, winter, 9:30 am",
    zone: "Australia/Sydney",
    now: "2026-07-14T23:30:00.000Z",
    day: "2026-07-15",
  },
  {
    name: "Sydney, summer, noon",
    zone: "Australia/Sydney",
    now: "2026-01-15T01:00:00.000Z",
    day: "2026-01-15",
  },
  {
    name: "Los Angeles, 6 pm",
    zone: "America/Los_Angeles",
    now: "2026-01-15T02:00:00.000Z",
    day: "2026-01-14",
  },
] as const;

const dayBefore = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  admin = await createUser("admin");
  const row = await rawSql.first<{ value: string }>(
    "SELECT value FROM core_settings WHERE key = 'org_timezone'",
  );
  zoneBefore = row ? (jsonColumnOf<string>(db, row.value) ?? null) : null;
});

afterAll(async () => {
  if (zoneBefore) await setZone(zoneBefore);
  else await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
});

describe("a closed date that is a plain date", () => {
  const steps: Record<string, string> = {};

  beforeAll(async () => {
    await reconcile(
      manifest(PIPE, {
        objects: {
          step: {
            label: "Step",
            plural: "Steps",
            titleField: "name",
            navigation: "settings",
            fields: {
              name: { type: "text", label: "Name", required: true },
              type: {
                type: "select",
                label: "Type",
                options: [
                  { value: "open", label: "Open" },
                  { value: "won", label: "Won" },
                  { value: "lost", label: "Lost" },
                ],
              },
              position: { type: "number", label: "Position" },
            },
          },
          job: {
            label: "Job",
            plural: "Jobs",
            titleField: "name",
            fields: {
              name: { type: "text", label: "Name", required: true },
              step: { type: "relation", label: "Step", to: `${PIPE}.step` },
              closedOn: { type: "date", label: "Closed on", readOnly: true },
            },
            stages: {
              field: "step",
              stage: { type: "type", order: "position" },
              closedDate: "closedOn",
            },
          },
        },
      } as never),
    );
    for (const [position, type] of ["open", "won"].entries()) {
      steps[type] = await create(`${PIPE}.step`, { name: type, type, position });
    }
  });

  const moveTo = async (id: string, step: string, now: string) =>
    (
      (await invokeByName(
        "record.update",
        { object: `${PIPE}.job`, id, values: { step: steps[step] } },
        context(admin, { clock: () => new Date(now) }),
      )) as { values: Record<string, unknown> }
    ).values;

  it.each(MOMENTS)("is the business's day: $name", async ({ zone, now, day }) => {
    await setZone(zone);
    const id = await create(`${PIPE}.job`, { name: unique("Job"), step: steps.open });
    expect((await moveTo(id, "won", now)).closedOn).toBe(day);
    // Reopened, it has none.
    expect((await moveTo(id, "open", now)).closedOn).toBeNull();
  });
});

describe("access until a plain date", () => {
  beforeAll(async () => {
    const shape = structuredClone(accessManifest(ACCESS)) as {
      objects: Record<string, { fields: Record<string, unknown> }>;
    };
    const enrolment = shape.objects.enrolment as { fields: Record<string, unknown> };
    enrolment.fields.until = { type: "date", label: "Until" };
    await reconcile(shape as never);
  });

  it.each(MOMENTS)("lasts through its last day there: $name", async ({ zone, now, day }) => {
    await setZone(zone);
    const object = getObject(`${ACCESS}.course`);
    if (!object) throw new Error("the course object is not installed");
    const course = await create(object.name, { title: unique("Course") });
    const holds = async (until: string) => {
      const who = await member(admin, "Dated");
      await create(`${ACCESS}.enrolment`, {
        code: unique("enr"),
        holder: who.personId,
        course,
        until,
      });
      return (await holdsAccess({ db: db.query, principal: who }, object, [course], now)).has(
        course,
      );
    };
    expect(await holds(day)).toBe(true);
    expect(await holds(dayBefore(day))).toBe(false);
  });
});
