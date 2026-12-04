// The Jobs seam's test pack (stage 58 step 7), shared by staffing-time-jobs*.test.ts: a job on
// stages (workedOn), a visit naming it, and a staffed crew place counting to the visit's job
// (`partOf: "visit.job"`); the tool runs, installs and grants the tests use.
import { env } from "cloudflare:workers";
import type { ActingUser } from "../src/index.ts";
import { context, createUser } from "./helpers.ts";

export const NOW = "2026-06-10T10:00:00.000Z";
export const BEFORE = "2026-05-01T00:00:00.000Z";

/** The test pack's objects, its id written in: stages, a job, a visit, a crew place, a note. */
export function jobObjects(ext: string) {
  return {
    trade: {
      label: "Trade",
      plural: "Trades",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    step: {
      label: "Step",
      plural: "Steps",
      titleField: "name",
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
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title", required: true },
        step: { type: "relation", label: "Step", to: `${ext}.step` },
      },
      stages: { field: "step", stage: { type: "type", order: "position" } },
      workedOn: { live: ["open"], title: "title", readers: `${ext}:manage` },
    },
    visit: {
      label: "Visit",
      plural: "Visits",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        job: { type: "relation", label: "Job", to: `${ext}.job`, personApproves: true },
      },
    },
    crew: {
      label: "Crew place",
      plural: "Crew places",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        visit: { type: "relation", label: "Visit", to: `${ext}.visit`, personApproves: true },
        trade: { type: "relation", label: "Trade", to: `${ext}.trade` },
        staff: { type: "user", label: "Staff" },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "booked", label: "Booked" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [{ from: "booked", to: "cancelled", by: ["staff"] }],
      },
      staffed: {
        who: { field: "staff" },
        starts: "startsAt",
        ends: "endsAt",
        kind: "trade",
        live: ["booked"],
      },
      workedOn: { live: ["booked"], title: "name", readers: `${ext}:manage`, partOf: "visit.job" },
    },
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  };
}

export function jobTools(ext: string) {
  return {
    jobTime: {
      description: "Read and approve the time recorded against a job",
      risk: "read",
      permission: `${ext}:manage`,
      inputSchema: { type: "object" },
      outputSchema: { type: "object" },
    },
  };
}

/** The time operations a pack's tools call. */
export const TIME_OPERATIONS = [
  "clockIn",
  "clockOut",
  "enter",
  "edit",
  "withdraw",
  "mine",
  "waiting",
  "differences",
  "approve",
  "reject",
  "reopen",
  "enterFor",
  "forRecord",
].map((n) => `staffing.time.${n}`);

/** A pack's tool run for `user` (the extension's account as the caller, the person verified). */
export function toolRun(
  ext: string,
  extUser: ActingUser,
  user: ActingUser,
  now: string,
  flags: { humanOnly?: boolean; actor?: string } = { humanOnly: true },
) {
  return context(extUser, {
    actor: "extension",
    clock: () => new Date(now),
    extension: {
      id: ext,
      permissions: { operations: TIME_OPERATIONS, objects: {} } as never,
      tool: {
        name: "time",
        humanOnly: flags.humanOnly ?? false,
        permission: "records:write",
        calledBy: { account: user.id, actor: flags.actor ?? "human" },
      },
    },
  });
}

/** Installs `ext` (shipped, active) with the installed manifest's parts the host reads. */
export async function install(ext: string, installed: object, owner: ActingUser) {
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(ext, JSON.stringify(installed), owner.id, BEFORE, BEFORE)
    .run();
}

export async function grant(user: ActingUser, permissions: string[]) {
  await env.DB.prepare("UPDATE core_user SET granted_permissions = ? WHERE id = ?")
    .bind(permissions.length ? JSON.stringify(permissions) : null, user.id)
    .run();
}

export async function extensionAccount(): Promise<ActingUser> {
  const user = await createUser("member");
  await env.DB.prepare("UPDATE core_user SET kind = 'extension' WHERE id = ?").bind(user.id).run();
  return user;
}

export async function utc(admin: ActingUser) {
  void admin;
  await env.DB.prepare(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify("UTC"), BEFORE)
    .run();
}
