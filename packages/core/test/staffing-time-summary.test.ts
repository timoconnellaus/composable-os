// Stage 58 step 5 (ADR 0851): the daily summary of time waiting. Once a local day, from 07:00 in
// the organisation's zone, each approver is told in one notice how many time entries wait for
// them and whose, never one notice per entry; never their own entries (unless they are the only
// approver, an admin, who may approve them); never a time, a note or a reason. Nothing is sent when
// nothing waits, before 07:00, or twice in a day. The person whose time waits is not told.
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, runStaffingDue } from "../src/index.ts";
import { createUser, db } from "./helpers.ts";

let seq = 0;
/** A waiting entry of `account` on `date` (UTC is the organisation's zone here), as stored. */
async function waiting(account: string, date: string, note: string | null = null) {
  seq += 1;
  const starts = Date.parse(`${date}T09:00:00.000Z`) / 1000 + seq * 600;
  await env.DB.prepare(
    `INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how, state, note,
       made_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'UTC', ?, 'entered', ?, ?, ?, ?, ?)`,
  )
    .bind(
      `tme_sum${seq}`,
      account,
      starts,
      starts + 300,
      date,
      "waiting",
      note,
      account,
      "2026-06-01T00:00:00.000Z",
      "2026-06-01T00:00:00.000Z",
    )
    .run();
}

async function named(role: "admin" | "member", name: string): Promise<ActingUser> {
  const user = await createUser(role);
  await env.DB.prepare("UPDATE core_user SET name = ? WHERE id = ?").bind(name, user.id).run();
  return { ...user, name };
}

async function told(account: string) {
  return (
    await env.DB.prepare(
      "SELECT title, body FROM core_notifications WHERE user_id = ? AND title LIKE '%for approval' ORDER BY created_at",
    )
      .bind(account)
      .all<{ title: string; body: string }>()
  ).results;
}

const at = (iso: string) => ({ clock: () => new Date(iso) });

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM core_time_entry").run();
  await env.DB.prepare("DELETE FROM core_staff_run").run();
  await env.DB.prepare("DELETE FROM core_notifications").run();
  // Only this test's people approve.
  await env.DB.prepare("UPDATE core_user SET deactivated_at = '2026-01-01T00:00:00.000Z'").run();
});

describe("the daily summary of time waiting", () => {
  it("tells each approver once a day from 07:00, in one notice, whose and how many, never their own", async () => {
    const owner = await named("admin", "Olive Owner");
    const manager = await named("admin", "Max Manager");
    const sam = await named("member", "Sam Cleaner");
    const ann = await named("member", "Ann Coach");
    await waiting(sam.id, "2026-06-10", "Traffic on the M1");
    await waiting(sam.id, "2026-06-10");
    await waiting(sam.id, "2026-06-11");
    await waiting(ann.id, "2026-06-11");
    await waiting(manager.id, "2026-06-11");

    // Before 07:00: nothing.
    const early = await runStaffingDue(db, at("2026-06-12T06:59:00.000Z"));
    expect(early.waiting).toBe(0);
    expect(await told(owner.id)).toEqual([]);

    const morning = await runStaffingDue(db, at("2026-06-12T07:00:00.000Z"));
    expect(morning.waiting).toBe(5);
    // The owner hears of everyone's; the manager of everyone's but their own.
    expect(await told(owner.id)).toEqual([
      {
        title: "5 time entries wait for approval",
        body: "From Sam Cleaner (3), Ann Coach (1) and Max Manager (1). Approve them, or send them back, in Time to approve.",
      },
    ]);
    expect(await told(manager.id)).toEqual([
      {
        title: "4 time entries wait for approval",
        body: "From Sam Cleaner (3) and Ann Coach (1). Approve them, or send them back, in Time to approve.",
      },
    ]);
    // The people whose time waits are not told, and no note, time or reason is in a notice.
    expect(await told(sam.id)).toEqual([]);
    expect(await told(ann.id)).toEqual([]);
    const all = await env.DB.prepare("SELECT title, body FROM core_notifications").all<{
      title: string;
      body: string;
    }>();
    for (const n of all.results) {
      expect(`${n.title} ${n.body}`).not.toMatch(/Traffic|09:|AM|PM/);
    }

    // Once a day: later the same day, nothing more.
    const again = await runStaffingDue(db, at("2026-06-12T15:00:00.000Z"));
    expect(again.waiting).toBe(0);
    expect(await told(owner.id)).toHaveLength(1);
    // The next morning, what still waits.
    await env.DB.prepare("UPDATE core_time_entry SET state = 'rejected' WHERE account_id = ?")
      .bind(sam.id)
      .run();
    const next = await runStaffingDue(db, at("2026-06-13T07:30:00.000Z"));
    expect(next.waiting).toBe(2);
    const owners = await told(owner.id);
    expect(owners).toHaveLength(2);
    expect(owners[1]?.title).toBe("2 time entries wait for approval");
  });

  it("sends nothing when nothing waits, and tells a lone admin of their own", async () => {
    const owner = await named("admin", "Olive Owner");
    const quiet = await runStaffingDue(db, at("2026-06-12T07:05:00.000Z"));
    expect(quiet.waiting).toBe(0);
    expect(await told(owner.id)).toEqual([]);
    // The only approver may approve their own (an admin when nobody else can): told of it.
    await waiting(owner.id, "2026-06-12");
    const next = await runStaffingDue(db, at("2026-06-13T07:05:00.000Z"));
    expect(next.waiting).toBe(1);
    expect(await told(owner.id)).toEqual([
      {
        title: "1 time entry waits for approval",
        body: "From Olive Owner (1). Approve it, or send it back, in Time to approve.",
      },
    ]);
  });
});
