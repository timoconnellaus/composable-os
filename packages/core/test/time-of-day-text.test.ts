// COS-61: a text field with the `timeOfDay` format (a class series' or a weekly duty's start time)
// is still stored as `HH:MM`, and the host refuses a value that is not a real time through every
// write path: a record write (the form, the API, MCP) and the CSV import. The export writes the
// stored `HH:MM`, and a list sorted by it orders 06:00 before 13:00.
import { describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

/** A refused call's message with its details (the field it names). */
async function refused(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (error) {
    const e = error as { message?: string; details?: unknown };
    return `${e.message} ${JSON.stringify(e.details ?? {})}`;
  }
  throw new Error("expected a refusal, and the call succeeded");
}

describe("a time of day kept as HH:MM text", () => {
  const ID = extId("tod");
  const SERIES = `${ID}.series`;
  let admin: ActingUser;
  const ctx = () => context(admin);
  const create = async (values: Record<string, unknown>) =>
    (await invoke("record.create", { object: SERIES, values }, ctx())) as {
      id: string;
      values: Record<string, unknown>;
    };
  const get = async (id: string) =>
    (
      (await invoke("record.get", { object: SERIES, id }, ctx())) as {
        values: Record<string, unknown>;
      }
    ).values;

  const series = manifest(ID, {
    objects: {
      series: {
        label: "Series",
        plural: "Series",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          time: {
            type: "text",
            label: "Starts at (local time)",
            format: "timeOfDay",
            required: true,
          },
        },
      },
    },
  });

  it("takes a real time, and stores and reads it as written", async () => {
    admin = await createUser("admin");
    await reconcile(series);
    for (const time of ["00:00", "06:00", "13:00", "23:59"]) {
      const made = await create({ name: unique("Strength"), time });
      expect((await get(made.id)).time).toBe(time);
    }
  });

  it("keeps a stored value that is saved untouched", async () => {
    const made = await create({ name: unique("Strength"), time: "06:00" });
    await invoke(
      "record.update",
      { object: SERIES, id: made.id, values: { name: "Renamed" } },
      ctx(),
    );
    expect((await get(made.id)).time).toBe("06:00");
  });

  it("refuses a value that is not a real time, naming the field, on create and update", async () => {
    for (const time of ["24:00", "12:60", "6:00", "noon"]) {
      expect(await refused(create({ name: unique("Strength"), time }))).toMatch(
        /Starts at|series\.time.*"field":"time"/,
      );
    }
    const made = await create({ name: unique("Strength"), time: "06:00" });
    const update = (values: Record<string, unknown>) =>
      invoke("record.update", { object: SERIES, id: made.id, values }, ctx());
    expect(await refused(update({ time: "25:00" }))).toMatch(/"field":"time"/);
    // Clearing a required start time is refused, as before.
    expect(await refused(update({ time: null }))).toMatch(/required/);
    expect(await refused(update({ time: "" }))).toMatch(/required/);
    expect((await get(made.id)).time).toBe("06:00");
  });

  it("sorts 06:00 before 13:00", async () => {
    const run = unique("Sorted");
    await create({ name: `${run} late`, time: "13:00" });
    await create({ name: `${run} early`, time: "06:00" });
    const list = (await invoke(
      "record.list",
      {
        object: SERIES,
        filter: { field: "name", op: "contains", value: run },
        sort: { field: "time", direction: "asc" },
      },
      ctx(),
    )) as { items: { values: Record<string, unknown> }[] };
    expect(list.items.map((i) => i.values.time)).toEqual(["06:00", "13:00"]);
  });

  it("exports the stored HH:MM and imports HH:MM, refusing a time that is not real", async () => {
    const run = unique("Csv");
    await create({ name: run, time: "06:00" });
    const exported = (await invoke(
      "export.csv",
      {
        object: SERIES,
        filter: { field: "name", op: "eq", value: run },
        columns: ["name", "time"],
      },
      ctx(),
    )) as { csv: string };
    expect(exported.csv.trim().split(/\r?\n/)).toEqual(["name,time", `${run},06:00`]);

    const csv = `name,time\n${run} a,07:30\n${run} b,24:00\n${run} c,noon\n`;
    const preview = (await invoke("import.records.preview", { object: SERIES, csv }, ctx())) as {
      rows: { row: number; errors: string[] }[];
    };
    expect(preview.rows.map((r) => r.errors.length > 0)).toEqual([false, true, true]);
    expect(preview.rows[1]?.errors.join()).toMatch(/Starts at \(local time\)/);
    const committed = (await invoke(
      "import.records.commit",
      { object: SERIES, csv, skipInvalid: true },
      ctx(),
    )) as { created: string[]; skipped: { row: number }[] };
    expect(committed.created).toHaveLength(1);
    expect(committed.skipped.map((s) => s.row)).toEqual([2, 3]);
    expect((await get(committed.created[0] as string)).time).toBe("07:30");
  });
});
