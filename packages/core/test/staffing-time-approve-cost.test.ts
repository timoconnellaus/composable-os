// Stage 58 step 2 (ADR 0851): what approving and the differences cost. One approval of a hundred
// entries of a hundred people, each changed (an overlap check, a guarded update and a notice
// each), stays well under D1's 1,000 statements per invocation and binds at most 100 variables to
// any statement (the local runtime enforces neither). The differences over 62 days for 30 people
// counted by time, each with a year of entries and a year of shifts, read a fixed number of
// statements, whatever the people or dates, and only the range's rows.
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { meterDatabase, type RawStatement, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

/** The meter (test/database.ts): statements, bound values and, on D1, rows read. */
const meter = meterDatabase();
const metered = meter.db;
const db = createCrmDb(metered);

const ext = extId("apprcost");
const DUTY = `${ext}.duty`;
const NOW = "2026-06-20T10:00:00.000Z";
const PEOPLE = 100;
const COUNTED = 30;
const DAYS = 365;

const objects = {
  kind: {
    label: "Kind",
    plural: "Kinds",
    titleField: "name",
    fields: { name: { type: "text", label: "Name", required: true } },
  },
  duty: {
    label: "Duty shift",
    plural: "Duty shifts",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name" },
      kind: { type: "relation", label: "Duty", to: `${ext}.kind` },
      staff: { type: "user", label: "Staff" },
      startsAt: { type: "datetime", label: "Starts at" },
      endsAt: { type: "datetime", label: "Ends at" },
      state: {
        type: "select",
        label: "State",
        options: [{ value: "scheduled", label: "Scheduled" }],
      },
    },
    states: { field: "state", initial: "scheduled", moves: [] },
    staffed: {
      who: { field: "staff" },
      starts: "startsAt",
      ends: "endsAt",
      kind: "kind",
      live: ["scheduled"],
    },
  },
};
const installed = {
  grantable: [`${ext}:manage`],
  restricted: [`${ext}:manage`],
  settings: { recordsTime: { type: "boolean", label: "Staff record their time", default: true } },
  staffing: { rosters: `${ext}:manage`, settings: { recordsTime: "recordsTime" } },
};

let extUser: ActingUser;
let manager: ActingUser;
const people: ActingUser[] = [];
const tool = (user: ActingUser, operation: string) =>
  context(extUser, {
    db,
    actor: "extension",
    clock: () => new Date(NOW),
    extension: {
      id: ext,
      permissions: { operations: [operation], objects: {} } as never,
      tool: {
        name: "time",
        humanOnly: true,
        permission: "records:write",
        calledBy: { account: user.id, actor: "human" },
      },
    },
  });

const now = Date.parse(NOW) / 1000;
const dateOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

beforeAll(async () => {
  const admin = await createUser("admin");
  extUser = await createUser("member");
  manager = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await rawSql.run(
    "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
    JSON.stringify([`${ext}:manage`]),
    manager.id,
  );
  await reconcile(manifest(ext, { objects } as never), NOW);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(installed),
    admin.id,
    NOW,
    NOW,
  );
  const list: RawStatement[] = [];
  for (let i = 0; i < PEOPLE; i++) {
    const who = await createUser("member");
    people.push(who);
    // One waiting entry yesterday, 09:00 to 12:00 UTC.
    const starts = now - 86_400 - 3600;
    list.push(
      rawSql.statement(
        "INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how, state, made_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'UTC', ?, 'entered', 'waiting', ?, ?, ?)",
        `tme_wait${i}`,
        who.id,
        starts,
        starts + 3 * 3600,
        dateOf(starts),
        who.id,
        NOW,
        NOW,
      ),
    );
  }
  for (let i = 0; i < COUNTED; i++) {
    const who = people[i] as ActingUser;
    list.push(
      rawSql.statement(
        "INSERT INTO core_staff_pay_basis (account_id, from_date, basis, set_by, set_at) VALUES (?, '2025-01-01', 'by_time', ?, ?)",
        who.id,
        admin.id,
        NOW,
      ),
    );
    // A year of shifts (06:00 to 08:00) and entries against every other one, before yesterday.
    for (let d = 2; d <= DAYS; d++) {
      const day = now - d * 86_400 - 4 * 3600;
      list.push(
        rawSql.statement(
          "INSERT INTO core_staff_time (object_type, record_id, account_id, starts, ends) VALUES (?, ?, ?, ?, ?)",
          DUTY,
          `shift_${i}_${d}`,
          who.id,
          day,
          day + 7200,
        ),
      );
      if (d % 2 === 0) {
        list.push(
          rawSql.statement(
            "INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, against_object, against_record, how, state, made_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'UTC', ?, ?, ?, 'entered', 'approved', ?, ?, ?)",
            `tme_y${i}_${d}`,
            who.id,
            day,
            day + 7200,
            dateOf(day),
            DUTY,
            `shift_${i}_${d}`,
            who.id,
            NOW,
            NOW,
          ),
        );
      }
    }
  }
  for (let i = 0; i < list.length; i += 500) await rawSql.batch(list.slice(i, i + 500));
}, 600_000);

describe("approving and the differences at size", () => {
  it("one approval of a hundred changed entries stays under D1's limits", async () => {
    meter.reset();
    const ids = people.map((_, i) => `tme_wait${i}`);
    const day = dateOf(now - 86_400 - 3600);
    const done = (await invokeByName(
      "staffing.time.approve",
      { ids, changes: ids.map((id) => ({ id, startsAt: `${day}T09:00`, endsAt: `${day}T11:30` })) },
      tool(manager, "staffing.time.approve"),
    )) as { approved: { state: string; recorded: unknown }[] };
    expect(done.approved).toHaveLength(PEOPLE);
    expect(done.approved.every((e) => e.state === "approved" && e.recorded)).toBe(true);
    expect(meter.statements).toBeGreaterThan(PEOPLE * 2);
    // 614 when written (ADR 0851): pinned near it, so a per-entry read added later shows.
    expect(meter.statements).toBeLessThanOrEqual(650);
    expect(Math.max(0, ...meter.bound)).toBeLessThanOrEqual(100);
  });

  it("the differences over 62 days read a fixed number of statements and the range's rows only", async () => {
    const read = async (from: string, to: string) => {
      meter.reset();
      const answer = (await invokeByName(
        "staffing.time.differences",
        { from, to },
        tool(manager, "staffing.time.differences"),
      )) as { items: { notRecorded: boolean }[] };
      return {
        answer,
        statements: meter.statements,
        rowsRead: meter.rowsRead,
        maxBound: Math.max(0, ...meter.bound),
      };
    };
    const short = await read(dateOf(now - 10 * 86_400), dateOf(now - 4 * 86_400));
    const long = await read(dateOf(now - 63 * 86_400), dateOf(now - 2 * 86_400));
    // Every other shift has no entry: flagged for each of the thirty people.
    expect(long.answer.items.filter((d) => d.notRecorded).length).toBeGreaterThanOrEqual(
      COUNTED * 29,
    );
    // 24 when written (ADR 0851), the same for 7 days or 62.
    expect(long.statements).toBeLessThanOrEqual(26);
    expect(long.statements).toBe(short.statements);
    expect(long.maxBound).toBeLessThanOrEqual(100);
    // A year of shifts and entries is in the tables: a week's read reads far fewer rows than a
    // year holds, and 62 days' grows with the range, never with the history.
    const year = COUNTED * DAYS * 1.5;
    if (short.rowsRead !== null && long.rowsRead !== null) {
      expect(short.rowsRead).toBeLessThan(year / 4);
      expect(long.rowsRead / short.rowsRead).toBeLessThan((62 / 7) * 1.5);
    }
  });
});
