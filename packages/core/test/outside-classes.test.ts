// Stage 83 step 5 (decision 17): the day's classes from the booking system's timetable as last
// loaded from a file, for the classes view on a screen. A shipped pack's tool reads them
// (`outside.classes`, tool-only): each class's start and end, its name, its type, its location and
// its coach's first name, never who is booked; nothing when no timetable is loaded or the
// connection is off. Against real Postgres. Every name here is invented.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type InvocationContext, invokeByName } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const NOW = "2026-11-24T09:00:00.000Z";
const PACK = "bookings";

let admin: ActingUser;

function b64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return e as { code: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
}

/** A screen's view read in Bookings, as the runtime runs it: the pack's tool, as the extension. */
function fromTool(id = PACK): InvocationContext {
  return context(admin, {
    actor: "extension",
    origin: { surface: "extension", extensionId: id },
    clock: () => new Date(NOW),
    extension: {
      id,
      permissions: { read: [], write: [], operations: ["outside.classes"], modules: ["ops"] },
      tool: { name: "screenClasses", humanOnly: false, permission: `${id}:screen` },
    },
  });
}

const classes = (date: string, ctx = fromTool()) =>
  invokeByName("outside.classes", { date }, ctx) as Promise<{
    date: string;
    zone: string;
    loaded: boolean;
    exportedOn: string | null;
    classes: {
      startsAt: string;
      endsAt: string;
      title: string;
      classType: string | null;
      location: string | null;
      coach: string | null;
    }[];
    truncated: boolean;
  }>;

async function install(id: string, source: "shipped" | "runtime") {
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", id);
  await db.query
    .insertInto("core_extensions")
    .values({
      id,
      source,
      status: "active",
      version: "0.1.0",
      commit_oid: "test",
      manifest: JSON.stringify({ id, version: "0.1.0" }),
      user_id: admin.id,
      installed_at: NOW,
      updated_at: NOW,
    } as never)
    .execute();
}

async function loadTimetable(text: string) {
  const human = context(admin, { clock: () => new Date(NOW) });
  const dry = (await invokeByName(
    "outside.file.preview",
    { kind: "timetable", file: b64(text) },
    human,
  )) as {
    ready: boolean;
    missing: string[];
    fingerprint: string;
  };
  expect(dry.ready, dry.missing.join()).toBe(true);
  await invokeByName(
    "outside.file.load",
    { kind: "timetable", file: b64(text), fingerprint: dry.fingerprint },
    human,
  );
}

beforeAll(async () => {
  admin = await createUser("admin");
  await install(PACK, "shipped");
});

describe("the day's classes from a loaded timetable (decision 17)", () => {
  it("are none until a timetable is loaded", async () => {
    expect(await classes("2026-11-25")).toMatchObject({ loaded: false, classes: [] });
  });

  it("are the day's classes in order, with the coach's first name and nobody booked", async () => {
    const tag = unique("oc").toLowerCase();
    await loadTimetable(
      [
        "Class ID,Class,Starts,Coach,Coach email,Client ID,Email,Status",
        `${tag}-c2,Mobility,2026-11-25 18:00,Sky Lee${tag},,${tag}-m2,,Booked`,
        `${tag}-c1,Strength,2026-11-25 07:00,Riley Morgan${tag},riley@${tag}.example.com,${tag}-m1,,Booked`,
        `${tag}-c1,Strength,2026-11-25 07:00,Riley Morgan${tag},riley@${tag}.example.com,${tag}-m3,,Checked in`,
        `${tag}-c3,Yoga,2026-11-26 07:00,Sky Lee${tag},,,,`,
      ].join("\n"),
    );
    const day = await classes("2026-11-25");
    expect(day.loaded).toBe(true);
    expect(day.date).toBe("2026-11-25");
    expect(day.classes.map((c) => [c.title, c.coach])).toEqual([
      ["Strength", "Riley"],
      ["Mobility", "Sky"],
    ]);
    for (const c of day.classes)
      expect(Date.parse(c.endsAt)).toBeGreaterThan(Date.parse(c.startsAt));
    // Who is booked, how many, and the coaches' surnames and addresses are never in it.
    const text = JSON.stringify(day);
    for (const never of [`${tag}-m1`, `Morgan${tag}`, `Lee${tag}`, "example.com", "booked"]) {
      expect(text).not.toContain(never);
    }
    expect((await classes("2026-11-26")).classes.map((c) => c.title)).toEqual(["Yoga"]);
    expect((await classes("2026-11-27")).classes).toEqual([]);
  });

  it("are a shipped pack's tool's to read: never staff directly, nor a runtime extension's", async () => {
    const staff = await refusal(
      invokeByName("outside.classes", { date: "2026-11-25" }, context(admin)),
    );
    expect(staff.code).toBe("unknown_operation");
    await install("someext", "runtime");
    const runtime = await refusal(classes("2026-11-25", fromTool("someext")));
    expect(runtime.code).toBe("unknown_operation");
  });

  it("refuse a day that fits the pattern but is no date, saying which field", async () => {
    for (const date of ["2026-02-31", "2026-13-01", "2026-00-10"]) {
      const refused = await refusal(classes(date));
      expect(refused.code, date).toBe("invalid_input");
      expect(refused.details, date).toMatchObject({ field: "date" });
    }
    expect((await refusal(classes("25/11/2026"))).code).toBe("invalid_input");
  });

  it("are no operation to a shipped pack that is switched off", async () => {
    await install("offpack", "shipped");
    await rawSql.run("UPDATE core_extensions SET status = 'disabled' WHERE id = 'offpack'");
    expect((await refusal(classes("2026-11-25", fromTool("offpack")))).code).toBe(
      "unknown_operation",
    );
  });

  it("are none while the connection is off", async () => {
    await rawSql.run("UPDATE core_outside_settings SET enabled = FALSE");
    try {
      expect(await classes("2026-11-25")).toMatchObject({ loaded: false, classes: [] });
    } finally {
      await rawSql.run("UPDATE core_outside_settings SET enabled = TRUE");
    }
  });
});
