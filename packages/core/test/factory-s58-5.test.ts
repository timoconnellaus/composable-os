// Stage 58 step 5: the 07:00 summary to approvers. Entries waiting for an approver are told to
// whoever approves time once a local day, from 07:00 in the organisation's zone, in one notice
// (not one per entry), through the roster's notices; never before 07:00, never twice a day, not to
// the person whose time it is, never with an entry's note; and not at all when nothing waits.
// The organisation is in Sydney (daylight time, +11, in October 2026). Every clock is injected.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, runStaffingDue } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";

const ext = extId("sumry");
const KIND = `${ext}.kind`;
const DUTY = `${ext}.duty`;
const ZONE = "Australia/Sydney";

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
      kind: { type: "relation", label: "Duty", to: KIND },
      staff: { type: "user", label: "Staff" },
      startsAt: { type: "datetime", label: "Starts at" },
      endsAt: { type: "datetime", label: "Ends at" },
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
      moves: [{ from: "scheduled", to: "cancelled", by: ["staff"] }],
    },
    staffed: {
      who: { field: "staff" },
      starts: "startsAt",
      ends: "endsAt",
      kind: "kind",
      live: ["scheduled"],
    },
  },
};
const fixture = manifest(ext, { objects } as never);
const installed = {
  grantable: [`${ext}:manage`],
  restricted: [`${ext}:manage`],
  settings: {
    recordsTime: { type: "boolean", label: "Staff record their time", default: false },
  },
  staffing: { rosters: `${ext}:manage`, settings: { recordsTime: "recordsTime" } },
};

// 14:00 in Sydney on Tuesday 6 October 2026.
const NOW = "2026-10-06T03:00:00.000Z";
const BEFORE = "2026-09-01T00:00:00.000Z";
// Wednesday 7 October, local: 06:30, 07:05, 07:40; Thursday 8 and Friday 9 October, 07:05.
const WED_0630 = "2026-10-06T19:30:00.000Z";
const WED_0705 = "2026-10-06T20:05:00.000Z";
const WED_0740 = "2026-10-06T20:40:00.000Z";
const THU_0705 = "2026-10-07T20:05:00.000Z";
const FRI_0705 = "2026-10-08T20:05:00.000Z";
const NOTE = "Secret note words";
const OPS = ["staffing.time.enter", "staffing.time.approve", "staffing.time.waiting"];

let admin: ActingUser;
let extUser: ActingUser;
let manager: ActingUser;
let sam: ActingUser;
let viewer: ActingUser;

const tool = (user: ActingUser, now = NOW) =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(now),
    extension: {
      id: ext,
      permissions: { operations: OPS, objects: {} } as never,
      tool: {
        name: "time",
        humanOnly: true,
        permission: "records:write",
        calledBy: { account: user.id, actor: "human" },
      },
    },
  });
const call = <T = { id: string }>(name: string, input: unknown, user: ActingUser, now = NOW) =>
  invokeByName(`staffing.time.${name}`, input, tool(user, now)) as Promise<T>;
const tick = (at: string) => runStaffingDue(db, { clock: () => new Date(at) });

/** Every notice `user` has had that speaks of time waiting. */
async function waitingNotices(user: ActingUser) {
  const rows = await env.DB.prepare(
    "SELECT title, body FROM core_notifications WHERE user_id = ? ORDER BY created_at",
  )
    .bind(user.id)
    .all<{ title: string; body: string | null }>();
  return rows.results.filter((n) => /wait/i.test(`${n.title} ${n.body ?? ""}`));
}
async function allNotices(user: ActingUser) {
  const rows = await env.DB.prepare(
    "SELECT title, body FROM core_notifications WHERE user_id = ? ORDER BY created_at",
  )
    .bind(user.id)
    .all<{ title: string; body: string | null }>();
  return rows.results;
}
const named = async (name: string, role: "member" | "viewer", grants: string[] = []) => {
  const user = await createUser(role);
  await env.DB.prepare("UPDATE core_user SET name = ?, granted_permissions = ? WHERE id = ?")
    .bind(name, grants.length ? JSON.stringify(grants) : null, user.id)
    .run();
  return user;
};

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await createUser("member");
  await env.DB.prepare("UPDATE core_user SET kind = 'extension' WHERE id = ?")
    .bind(extUser.id)
    .run();
  await env.DB.prepare(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify(ZONE), BEFORE)
    .run();
  await reconcile(fixture, BEFORE);
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(ext, JSON.stringify(installed), admin.id, BEFORE, BEFORE)
    .run();
  await env.DB.prepare(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
  )
    .bind(ext, JSON.stringify({ recordsTime: true }), BEFORE, admin.id)
    .run();
  manager = await named("Manager Mo", "member", [`${ext}:manage`]);
  sam = await named("Cleaner Sam", "member");
  viewer = await named("Colleague Val", "member");
}, 60_000);

describe("the 07:00 summary of time waiting (stage 58 step 5)", () => {
  it("nothing waiting: no summary", async () => {
    await tick("2026-10-05T20:05:00.000Z");
    expect(await waitingNotices(admin)).toEqual([]);
    expect(await waitingNotices(manager)).toEqual([]);
  });

  it("tells each approver once a day from 07:00 in one notice, never the person or anyone else, never a note", async () => {
    // Three entries with no shift: each waits for an approver.
    const entered: string[] = [];
    for (const [from, to] of [
      ["2026-10-06T06:00", "2026-10-06T07:00"],
      ["2026-10-06T08:00", "2026-10-06T09:00"],
      ["2026-10-06T10:00", "2026-10-06T11:00"],
    ] as const) {
      const out = await call(
        "enter",
        { startsAt: from, endsAt: to, against: null, note: NOTE },
        sam,
      );
      entered.push(out.id);
    }
    const waiting = await call<{ items: unknown[] }>("waiting", {}, manager);
    expect(waiting.items.length).toBe(3);

    // Before 07:00 local: nothing.
    await tick(WED_0630);
    expect(await waitingNotices(admin)).toHaveLength(0);
    expect(await waitingNotices(manager)).toHaveLength(0);

    // From 07:00: one notice each, not one per entry.
    await tick(WED_0705);
    expect(await waitingNotices(admin)).toHaveLength(1);
    expect(await waitingNotices(manager)).toHaveLength(1);

    // Never twice the same day.
    await tick(WED_0740);
    expect(await waitingNotices(admin)).toHaveLength(1);
    expect(await waitingNotices(manager)).toHaveLength(1);

    // Not the person whose time it is, not another staff member.
    expect(await waitingNotices(sam)).toHaveLength(0);
    expect(await waitingNotices(viewer)).toHaveLength(0);

    // No note reaches the notice.
    const [notice] = await waitingNotices(manager);
    expect(`${notice?.title} ${notice?.body ?? ""}`).not.toContain(NOTE);
    for (const n of await allNotices(admin)) {
      expect(`${n.title} ${n.body ?? ""}`).not.toContain(NOTE);
    }

    // Still waiting the next morning: told again, once.
    await tick(THU_0705);
    expect(await waitingNotices(manager)).toHaveLength(2);

    // Once all are approved, the next morning says nothing.
    await call("approve", { ids: entered }, manager, THU_0705);
    await tick(FRI_0705);
    expect(await waitingNotices(manager)).toHaveLength(2);
    expect(await waitingNotices(admin)).toHaveLength(2);
  });
});
