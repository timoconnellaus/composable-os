// Checklists' operations (stage 45 step 4b, ADR 0650).
//
// **Templates** are the business's own words, not personal: every staff account reads them
// (`checklist.list`, `checklist.get`); a person holding `checklists:write` (admins, and anyone an
// admin grants it) writes them in Settings → Checklists (`checklist.save`). An AI acting for such a
// person may draft one, and its write always waits for a person who holds it too (`alwaysReview`
// for the assistant and MCP, and the approver's permission checked at approval): what staff are
// asked to do never changes on an AI's word alone.
//
// **Runs and ticks** are tool-only, as the roster's operations are (ADR 0621): called from a
// shipped pack's tool run (Rostering's), for the staff account the pipeline verified as the tool's
// caller (`ctx.extension.tool.calledBy`, ADR 0625), never anything in the input. Each is a
// person's own, at the screen: the calling tool is `humanOnly` and the caller a person, so no
// assistant, MCP client or automation reads how a checklist went or ticks it (a tick says a person
// did the step). The run's person ticks their own; whoever oversees it may tick for them, with
// why, recorded as theirs for that person; nobody else reads or ticks it, and to anyone else a run
// is not there. Who oversees a record's checklist is its declaration's `oversees` permission's
// holders and the admins (Equipment's managers), or, where it names none, those who roster (ADR
// 0861, checklists/overseers.ts). What someone writes on a step, why it was not done and why it was ticked for
// someone never reaches the audit log, a notice, an error or a stored reply: the inputs are
// redacted and the writes answer without them.

import { type CrmDb, flag, jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { DAY_OBJECT, scheduleOf } from "../checklists/days.ts";
import {
  declaredOf,
  flagValue,
  GRACE_SECONDS,
  inWindow,
  MAX_STEPS,
  makeRunStatement,
  type RecordFacts,
  recordFacts,
  stepsOf,
  templateCopies,
  usable,
} from "../checklists/index.ts";
import { checklistObjects, isOverseer, overseenBy } from "../checklists/overseers.ts";
import {
  checklistDue,
  checklistWorkDue,
  latestTicks,
  type RunRow,
  type RunView,
  runOf,
  runViews,
  TICKS_PER_STEP,
  ticked,
} from "../checklists/runs.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnknownOperationError,
  ValidationError,
} from "../errors.ts";
import type { GateFloor } from "../gate.ts";
import { newId } from "../ids.ts";
import { invoke } from "../invoke.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { availablePackRoles, spells } from "../pack-roles.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { toolCaller } from "../staffing/rosterers.ts";
import { titles } from "../staffing/week.ts";
import { addLocalDays, parseLocalDate, wallClockToInstant } from "../time/local.ts";
import { SYSTEM_USER } from "../users.ts";
import { assertShippedToolRun } from "./staffing.ts";
import { grantable } from "./user.ts";

// --- Templates ------------------------------------------------------------------------------------

const stepInput = z.object({
  text: z.string().trim().min(1).max(300).describe("What to do, in a line"),
  required: z.boolean().default(true).describe("Must be ticked (done or not done with why)"),
  note: z.boolean().default(false).describe("Asks for a note: ticking it done needs one"),
});

/** Who may do a scheduled checklist (ADR 0651). */
export const whoInput = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("staff") }),
    z.object({
      kind: z.literal("role"),
      role: z
        .string()
        .min(1)
        .max(81)
        .describe("admin, member, or a pack's fixed role (rostering.team, bookings.staffmember)"),
    }),
    z.object({
      kind: z.literal("grant"),
      permission: z
        .string()
        .min(1)
        .max(81)
        .describe("A permission an admin grants one by one (user.grantablePermissions)"),
    }),
  ])
  .describe(
    "Who may do it: everyone on staff, the people with a role, or those granted a permission",
  );

const scheduleInput = z.object({
  days: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .describe("The days of the week it is due, 1 Monday to 7 Sunday, in the business's time zone"),
  dueBy: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "a time, HH:MM")
    .nullable()
    .optional()
    .describe("The local time it is due by"),
  who: whoInput,
});

export const scheduleShape = z
  .object({
    days: z.array(z.number().int()),
    dueBy: z.string().nullable(),
    who: z.object({ kind: z.enum(["staff", "role", "grant"]), value: z.string().nullable() }),
  })
  .nullable()
  .describe("Its standing schedule, when it is done on its own (not only on a duty)");

const scheduleView = (row: {
  days: string | null;
  due_by: string | null;
  doers_kind: "staff" | "role" | "grant" | null;
  doers_value: string | null;
}) => {
  const s = scheduleOf(row);
  return s ? { days: s.days, dueBy: s.dueBy, who: s.doers } : null;
};

const templateShape = z.object({
  id: z.string(),
  name: z.string(),
  purpose: z.string().nullable(),
  active: z.boolean(),
  version: z.number().int(),
  steps: z.array(z.object({ text: z.string(), required: z.boolean(), note: z.boolean() })),
  schedule: scheduleShape,
  updatedAt: z.string(),
  updatedBy: z.string(),
});

export const checklistList = defineOperation({
  name: "checklist.list",
  description:
    "The business's checklists (templates of steps staff tick off on a duty: a close-down " +
    "clean, opening up), each with its purpose, whether it is in use (`active`: only an active " +
    "one can be picked), its version and how many steps it has, and its standing schedule if " +
    "it is done on its own (the days it is due, the time it is due by, who may do it). Not how " +
    "any checklist went. Read-only.",
  input: z.object({
    active: z.boolean().optional().describe("Only active ones (true) or inactive ones (false)"),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        purpose: z.string().nullable(),
        active: z.boolean(),
        version: z.number().int(),
        steps: z.number().int(),
        schedule: scheduleShape,
        updatedAt: z.string(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    let q = ctx.db
      .selectFrom("core_checklist as c")
      .select([
        "c.id",
        "c.name",
        "c.purpose",
        "c.active",
        "c.version",
        "c.updated_at",
        "c.days",
        "c.due_by",
        "c.doers_kind",
        "c.doers_value",
        sql<number>`(SELECT count(*) FROM core_checklist_step s WHERE s.checklist_id = c.id)`.as(
          "steps",
        ),
      ])
      .orderBy("c.active", "desc")
      .orderBy("c.name")
      .orderBy("c.id")
      .limit(500);
    if (input.active !== undefined) {
      q = q.where(input.active ? sql<boolean>`c.active` : sql<boolean>`NOT c.active`);
    }
    const rows = await q.execute();
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        purpose: r.purpose,
        active: flag(r.active),
        version: r.version,
        steps: Number(r.steps),
        schedule: scheduleView(r),
        updatedAt: r.updated_at,
      })),
    };
  },
});

export const checklistGet = defineOperation({
  name: "checklist.get",
  description:
    "One checklist with its steps in order: each step's text, whether it is required and " +
    "whether it asks for a note. Read-only.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: templateShape,
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_checklist")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("checklist", input.id);
    const copy = (await templateCopies(ctx.db, [row.id])).get(row.id);
    return {
      id: row.id,
      name: row.name,
      purpose: row.purpose,
      active: flag(row.active),
      version: row.version,
      steps: copy?.steps ?? [],
      schedule: scheduleView(row),
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    };
  },
});

export const checklistWhoChoices = defineOperation({
  name: "checklist.whoChoices",
  description:
    "Who a checklist done on its own can be for (ADR 0651), for the form that writes one: the " +
    "roles (admins, members, and the fixed roles installed packs give, such as a cleaner's or a " +
    "coach's) and the permissions an admin can grant one by one, each with its label. Names no " +
    "account. For those who write checklists, a person's own read (the grantable permissions are " +
    "otherwise an admin's to read). Read-only.",
  input: z.object({}),
  output: z.object({
    roles: z.array(z.object({ role: z.string(), label: z.string() })),
    grants: z.array(z.object({ permission: z.string(), label: z.string() })),
  }),
  permission: "checklists:write",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const packRoles = await availablePackRoles(ctx.db);
    return {
      roles: [
        { role: "admin", label: "Admins" },
        { role: "member", label: "Members" },
        ...packRoles.map((r) => ({ role: r.name, label: r.label })),
      ],
      grants: (await grantable(ctx)).map((g) => ({ permission: g.permission, label: g.label })),
    };
  },
});

export const checklistSave = defineOperation({
  name: "checklist.save",
  description:
    "Write a checklist: a new one (no `id`), or a change to one (its name, purpose, whether it " +
    "is in use, and its steps, given whole and in order; at most 50). Shifts already given a run " +
    "of it keep the steps as they were; later runs copy the new ones. A standing `schedule` " +
    "makes it a checklist done on its own (ADR 0651): due on those days of the week in the " +
    "business's time zone, by a time, by whoever it names (everyone on staff, a role or pack " +
    "role, or a grant); each due day gets one run, opened at the start of the day and missed if " +
    "not finished by its end. Left out, a change keeps the schedule; null removes it. Needs " +
    "checklists:write. An " +
    "assistant's or MCP client's write always waits for a person who holds it too, so staff " +
    "are only ever asked to follow a checklist a person approved.",
  input: z.object({
    id: z.string().min(1).max(64).optional().describe("The checklist to change; empty: a new one"),
    name: z.string().trim().min(1).max(120),
    purpose: z.string().trim().max(500).nullable().optional(),
    active: z.boolean().default(true),
    steps: z.array(stepInput).min(1).max(MAX_STEPS),
    schedule: scheduleInput.nullable().optional(),
  }),
  output: z.object({ id: z.string(), version: z.number().int(), changed: z.boolean() }),
  permission: "checklists:write",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // A draft waits for a person (decision 25): the assistant never changes what staff are asked to
  // do on its own.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const steps = input.steps.map((s) => ({ text: s.text, required: s.required, note: s.note }));
    const purpose = input.purpose?.trim() ? input.purpose.trim() : null;
    const schedule =
      input.schedule === undefined ? undefined : await scheduleColumns(ctx, input.schedule);
    if (!input.id) {
      const id = newId("checklist");
      ctx.write(
        ctx.db.insertInto("core_checklist").values({
          id,
          name: input.name,
          purpose,
          active: flagValue(input.active),
          version: 1,
          ...(schedule ?? {}),
          created_by: ctx.user.id,
          created_at: ctx.now,
          updated_by: ctx.user.id,
          updated_at: ctx.now,
        }),
        ...stepWrites(ctx, id, steps),
      );
      ctx.recordChange({
        object: "checklist",
        id,
        action: "create",
        after: {
          name: input.name,
          purpose,
          active: input.active,
          steps: steps.length,
          schedule: schedule?.days ? schedule : null,
        },
      });
      return { id, version: 1, changed: true };
    }
    const before = await ctx.db
      .selectFrom("core_checklist")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!before) throw new NotFoundError("checklist", input.id);
    const old = (await templateCopies(ctx.db, [before.id])).get(before.id)?.steps ?? [];
    const stepsChanged = JSON.stringify(old) !== JSON.stringify(steps);
    const beforeSchedule = {
      // As scheduleColumns writes it (Postgres reads the `jsonb` back as the array).
      days: before.days === null ? null : JSON.stringify(jsonColumn(before.days)),
      due_by: before.due_by,
      doers_kind: before.doers_kind,
      doers_value: before.doers_value,
    };
    const scheduleChanged =
      schedule !== undefined && JSON.stringify(schedule) !== JSON.stringify(beforeSchedule);
    const changed =
      stepsChanged ||
      scheduleChanged ||
      before.name !== input.name ||
      before.purpose !== purpose ||
      flag(before.active) !== input.active;
    if (!changed) return { id: before.id, version: before.version, changed: false };
    // The version follows what a run copies: its name and steps.
    const version =
      stepsChanged || before.name !== input.name ? before.version + 1 : before.version;
    ctx.write(
      // Two saves racing, planned from one version: the second fails whole.
      sql`INSERT INTO core_staff_guard (expected, actual) SELECT 1, count(*) FROM core_checklist WHERE id = ${before.id} AND version = ${before.version} AND updated_at = ${before.updated_at}`.compile(
        ctx.db,
      ),
      ctx.db
        .updateTable("core_checklist")
        .set({
          name: input.name,
          purpose,
          active: flagValue(input.active),
          version,
          ...(scheduleChanged ? schedule : {}),
          updated_by: ctx.user.id,
          updated_at: ctx.now,
        })
        .where("id", "=", before.id),
      ...(stepsChanged
        ? [
            ctx.db.deleteFrom("core_checklist_step").where("checklist_id", "=", before.id),
            ...stepWrites(ctx, before.id, steps),
          ]
        : []),
    );
    ctx.recordChange({
      object: "checklist",
      id: before.id,
      action: "update",
      before: {
        name: before.name,
        purpose: before.purpose,
        active: flag(before.active),
        steps: old.length,
        ...(scheduleChanged ? { schedule: before.days ? beforeSchedule : null } : {}),
      },
      after: {
        name: input.name,
        purpose,
        active: input.active,
        steps: steps.length,
        ...(scheduleChanged ? { schedule: schedule?.days ? schedule : null } : {}),
      },
    });
    return { id: before.id, version, changed: true };
  },
});

/**
 * A schedule's columns, checked: a role is admin, member or a pack role an admin can give now; a
 * grant is one an admin can grant now (ADR 0651). Null clears the schedule.
 */
async function scheduleColumns(
  ctx: HandlerContext,
  schedule: z.output<typeof scheduleInput> | null,
): Promise<{
  days: string | null;
  due_by: string | null;
  doers_kind: "staff" | "role" | "grant" | null;
  doers_value: string | null;
}> {
  if (schedule === null) return { days: null, due_by: null, doers_kind: null, doers_value: null };
  let who = schedule.who;
  if (who.kind === "role" && who.role !== "admin" && who.role !== "member") {
    const named = who.role;
    const found = (await availablePackRoles(ctx.db)).find((r) => spells(r, named));
    if (!found) {
      throw new ValidationError(
        `${named} is not a role: name admin, member or a pack's fixed role that is installed.`,
        { field: "schedule.who.role", rule: "checklist_who" },
      );
    }
    // Stored as the role is listed (ADR 0990), whichever pack's spelling was given.
    who = { ...who, role: found.name };
  }
  if (who.kind === "grant") {
    const choices = await grantable(ctx);
    if (!choices.some((g) => g.permission === who.permission)) {
      throw new ValidationError(
        `${who.permission} is not a permission an admin can grant (user.grantablePermissions).`,
        { field: "schedule.who.permission", rule: "checklist_who" },
      );
    }
  }
  return {
    days: JSON.stringify([...new Set(schedule.days)].sort((a, b) => a - b)),
    due_by: schedule.dueBy ?? null,
    doers_kind: who.kind,
    doers_value: who.kind === "role" ? who.role : who.kind === "grant" ? who.permission : null,
  };
}

function stepWrites(
  ctx: HandlerContext,
  id: string,
  steps: readonly { text: string; required: boolean; note: boolean }[],
) {
  return steps.map((s, position) =>
    ctx.db.insertInto("core_checklist_step").values({
      checklist_id: id,
      position,
      text: s.text,
      required: flagValue(s.required),
      asks_note: flagValue(s.note),
    }),
  );
}

// --- Who calls a run ------------------------------------------------------------------------------

/**
 * A run's caller: a shipped pack's tool a person calls themselves (never an AI acting for one),
 * for their own account. Answers that account.
 */
export async function personAtScreen(ctx: HandlerContext, name: string): Promise<string> {
  await assertShippedToolRun(ctx, name);
  const tool = ctx.extension?.tool;
  if (tool?.humanOnly !== true || tool.calledBy?.actor !== "human") {
    throw new ForbiddenError(
      "A checklist is a person's own: only they (or whoever oversees it, for them) read or tick it, never an assistant.",
      { rule: "human_only" },
    );
  }
  return toolCaller(ctx) as string;
}

const recordInput = {
  object: z
    .string()
    .min(1)
    .max(81)
    .describe("The record's object, e.g. rostering.shift or equipment.maintenance"),
  id: z.string().min(1).max(64),
};

/** A record that declares `checklists`, as it is now; not found when it is not one. */
async function factsFor(ctx: HandlerContext, object: string, id: string): Promise<RecordFacts> {
  const d = declaredOf(object);
  const facts = d ? (await recordFacts(ctx.db, d, [id])).get(id) : undefined;
  if (!facts) throw new NotFoundError(object, id);
  return facts;
}

interface Standing {
  account: string;
  /** The record's person now, while its run is open (or not made yet): theirs to tick. */
  isPerson: boolean;
  /** They oversee the record's checklist (ADR 0861): read it whole, tick for its person. */
  rosters: boolean;
  /** Whether they may read the run. */
  reads: boolean;
}

/**
 * The caller's standing toward a record's run (ADR 0650, the review of PR #298; ADR 0861). Who
 * reads it: those who oversee it; while it is open (or not made yet), the record's person now;
 * once closed, the person it closed for (`account_id`), never whoever is on the record later; and
 * anyone who made a tick on it, who reads their own ticks' words only (`runViews`).
 */
async function standing(
  ctx: HandlerContext,
  account: string,
  facts: RecordFacts,
  run: RunRow | null,
): Promise<Standing> {
  const open = run === null || run.state === "open";
  const isPerson = open && facts.account !== null && facts.account === account;
  const rosters = await isOverseer(ctx.db, account, facts.object);
  let reads = isPerson || rosters || (!open && run?.account_id === account);
  if (!reads && run) {
    const ticked = await ctx.db
      .selectFrom("core_checklist_tick")
      .select("id")
      .where("run_id", "=", run.id)
      .where("ticked_by", "=", account)
      .executeTakeFirst();
    reads = ticked !== undefined;
  }
  return { account, isPerson, rosters, reads };
}

/** How a checklist went is not there for anyone else (not even that it was missed). */
const notThere = (object: string, id: string) => new NotFoundError(`checklist of ${object}`, id);

// --- Shapes ---------------------------------------------------------------------------------------

export const tickShape = z.object({
  id: z.string(),
  state: z.enum(["done", "not_done", "cleared"]),
  done: z.boolean(),
  why: z.string().nullable(),
  note: z.string().nullable(),
  onBehalfWhy: z.string().nullable(),
  withheld: z
    .boolean()
    .describe("It has words only its author and whoever oversees it read (a note, why)"),
  by: z.string(),
  byName: z.string(),
  for: z.string(),
  forName: z.string(),
  onBehalf: z.boolean().describe("Ticked for the run's person by someone who oversees it"),
  at: z.string(),
  label: z
    .string()
    .describe('"Ticked by X", or "Ticked by X for Y" for a tick on someone\'s behalf'),
});

export const runShape = z.object({
  id: z.string(),
  object: z.string(),
  record: z.string(),
  template: z.object({ id: z.string(), name: z.string(), version: z.number().int() }),
  state: z.enum(["open", "done", "missed", "cancelled"]),
  account: z.string().nullable(),
  name: z.string().nullable(),
  opens: z.string(),
  closes: z.string(),
  tickUntil: z.string(),
  madeAt: z.string(),
  closedAt: z.string().nullable(),
  closedBy: z.string().nullable(),
  closedByName: z.string().nullable(),
  closedWhy: z.string().nullable(),
  steps: z.array(
    z.object({
      position: z.number().int(),
      text: z.string(),
      required: z.boolean(),
      asksNote: z.boolean(),
      tick: tickShape.nullable().describe("The step's latest tick"),
      history: z
        .array(tickShape)
        .describe(
          "Its earlier ticks, the latest 20: every one for whoever oversees it, your own otherwise",
        ),
      historyTruncated: z.boolean().describe("Earlier ticks were left out"),
      missed: z.boolean(),
    }),
  ),
  corrections: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      by: z.string(),
      byName: z.string(),
      at: z.string(),
    }),
  ),
});

// --- Reading a record's checklist -----------------------------------------------------------------

export const checklistForRecord = defineOperation({
  name: "checklist.forRecord",
  description:
    "Tool-only (a shipped pack's tool): the record's checklist (a shift's, a maintenance's) and " +
    "how it is going, for the record's person or whoever oversees it: each step, its latest tick " +
    "(who ticked it, and for whom), what was missed, and corrections; what someone wrote on a " +
    "tick only to its author and whoever oversees it. Before its run is made, the checklist's " +
    "steps as they are now. `canTick` says whether the caller may tick it now (the record's " +
    "person, or whoever oversees it for them, from when the record opens until 2 hours after it " +
    "closes). To anyone else it is not there. A person's own read, never an assistant's. " +
    "Read-only.",
  input: z.object(recordInput),
  output: z.object({
    template: z.object({ id: z.string(), name: z.string() }).nullable(),
    run: runShape.nullable(),
    preview: z
      .array(z.object({ text: z.string(), required: z.boolean(), asksNote: z.boolean() }))
      .nullable()
      .describe("The steps as they are now, before the run is made"),
    opens: z.string().nullable(),
    closes: z.string().nullable(),
    tickUntil: z.string().nullable(),
    canTick: z.boolean(),
    /** Ticking is for someone else (the caller oversees it and is not the person). */
    onBehalf: z.boolean(),
    forName: z.string().nullable().describe("Whose run it is now"),
    you: z.string().describe("The reader's account"),
    youRoster: z
      .boolean()
      .describe("The reader oversees it: they may change anyone's tick (as youOversee)"),
    youOversee: z.boolean().describe("The reader oversees it: they may change anyone's tick"),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  auditForPeople: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const account = await personAtScreen(ctx, "checklist.forRecord");
    const facts = await factsFor(ctx, input.object, input.id);
    const run = await runOf(ctx.db, facts.object, facts.id);
    const s = await standing(ctx, account, facts, run);
    if (!s.reads) throw notThere(input.object, input.id);
    const now = Math.floor(Date.parse(ctx.now) / 1000);
    const template = run
      ? { id: run.checklist_id, name: run.name }
      : facts.template
        ? await (async () => {
            const t = (await templateCopies(ctx.db, [facts.template as string])).get(
              facts.template as string,
            );
            return usable(t) ? t : null;
          })()
        : null;
    const view = run
      ? ((await runViews(ctx.db, [run], { account, rosters: s.rosters }))[0] as RunView)
      : null;
    const preview =
      !run && template && "steps" in template
        ? template.steps.map((st) => ({ text: st.text, required: st.required, asksNote: st.note }))
        : null;
    const open = run ? run.state === "open" : template !== null;
    const canTick =
      open &&
      facts.live &&
      facts.account !== null &&
      inWindow(facts, now) &&
      (s.isPerson || s.rosters);
    const iso = (n: number | null) => (n === null ? null : new Date(n * 1000).toISOString());
    const names = facts.account
      ? await ctx.db
          .selectFrom("core_user")
          .select(["name", "email"])
          .where("id", "=", facts.account)
          .executeTakeFirst()
      : undefined;
    return {
      template: template ? { id: template.id, name: template.name } : null,
      run: view,
      preview,
      opens: iso(facts.opens),
      closes: iso(facts.closes),
      tickUntil: iso(facts.closes === null ? null : facts.closes + GRACE_SECONDS),
      canTick,
      onBehalf: canTick && !s.isPerson,
      forName: names ? names.name || names.email : null,
      you: account,
      youRoster: s.rosters,
      youOversee: s.rosters,
    };
  },
});

// --- Ticking --------------------------------------------------------------------------------------

/**
 * What a tick or a done needs: the record live with someone on it, inside its window, a run (made
 * now from its template if the cron has not yet), open, and the caller its person or whoever
 * oversees it (who then says why).
 */
async function prepareTick(
  ctx: HandlerContext,
  name: string,
  input: { object: string; id: string; forWhy?: string | undefined },
): Promise<{
  account: string;
  facts: RecordFacts & { account: string };
  run: RunRow | null;
  make: ReturnType<typeof makeRunStatement> | null;
  runId: string;
  steps: ReturnType<typeof stepsOf>;
  onBehalf: boolean;
}> {
  const account = await personAtScreen(ctx, name);
  const facts = await factsFor(ctx, input.object, input.id);
  const run = await runOf(ctx.db, facts.object, facts.id);
  const s = await standing(ctx, account, facts, run);
  if (!s.isPerson && !s.rosters) {
    if (s.reads && run?.state === "open") {
      throw new ForbiddenError(
        "This checklist is no longer yours to tick: its record is someone else's now.",
        { rule: "checklist_not_yours" },
      );
    }
    if (!s.reads) throw notThere(input.object, input.id);
  }
  if (run && run.state !== "open") {
    throw new ConflictError(
      `This checklist is ${run.state === "done" ? "done" : `closed (${run.state})`}, so it does not change.`,
      { rule: "checklist_closed", state: run.state },
    );
  }
  if (!facts.live) {
    throw new ConflictError(
      "This record is not on (cancelled, ended or removed), so its checklist is not ticked.",
      { rule: "checklist_not_live" },
    );
  }
  if (facts.account === null) {
    throw new ConflictError(
      "Nobody is on this record, so there is nobody to tick its checklist for.",
      { rule: "checklist_nobody" },
    );
  }
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  if (!inWindow(facts, now)) {
    const early = facts.opens !== null && now < facts.opens;
    throw new ConflictError(
      early
        ? "This checklist opens when its record starts."
        : "This checklist closed 2 hours after its record ended.",
      { rule: "checklist_window", opens: facts.opens, closes: facts.closes },
    );
  }
  const onBehalf = !s.isPerson;
  if (onBehalf && !input.forWhy?.trim()) {
    throw new ValidationError(
      "Ticking for someone else needs a reason (it is kept with the tick).",
      { field: "forWhy", rule: "checklist_for_why" },
    );
  }
  let make: ReturnType<typeof makeRunStatement> | null = null;
  let runId = run?.id ?? "";
  let steps = run ? stepsOf(run.steps) : [];
  if (!run) {
    const template = facts.template
      ? (await templateCopies(ctx.db, [facts.template])).get(facts.template)
      : undefined;
    if (!usable(template)) throw notThere(input.object, input.id);
    runId = newId("checklistRun");
    make = makeRunStatement(ctx.db, runId, facts, template, ctx.now);
    steps = template.steps;
  }
  return {
    account,
    facts: facts as RecordFacts & { account: string },
    run,
    make,
    runId,
    steps,
    onBehalf,
  };
}

export const PRIVATE_INPUTS = ["note", "why", "forWhy"];

export const checklistTick = defineOperation({
  name: "checklist.tick",
  description:
    "Tool-only (a shipped pack's tool): tick one step of the record's checklist (a shift's, a " +
    "maintenance's): done (with a note where the step asks for one), not done (with why), or " +
    "clear it. Every tick is kept: a later one of the same step is added, and the latest counts. " +
    "The record's person ticks their own and changes only their own ticks; whoever oversees it " +
    "may tick for them, with why (`forWhy`), kept as ticked by them for that person, never as the " +
    "person's own. From when the record starts until 2 hours after it ends; a checklist marked " +
    "done never changes. A person's own act, never an assistant's.",
  input: z.object({
    ...recordInput,
    step: z
      .number()
      .int()
      .min(0)
      .max(MAX_STEPS - 1)
      .describe("The step's position, from 0"),
    state: z.enum(["done", "not_done", "clear"]),
    note: z.string().trim().max(1000).optional().describe("What was found or done"),
    why: z.string().trim().max(500).optional().describe("Why it was not done"),
    forWhy: z.string().trim().max(500).optional().describe("Ticking for someone else: why"),
  }),
  output: z.object({
    run: z.string(),
    step: z.number().int(),
    state: z.enum(["done", "not_done", "clear"]),
    ticked: z.number().int().describe("Steps ticked now"),
    of: z.number().int(),
  }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  auditForPeople: true,
  mcp: { expose: false },
  // What someone wrote on a step, why it was not done, why it was ticked for them: private.
  redact: [...PRIVATE_INPUTS, "state"],
  // Which run and step only: never how it went.
  auditSummary: (output) => ({ run: output.run, step: output.step }),
  async handler(input, ctx) {
    const p = await prepareTick(ctx, "checklist.tick", input);
    const step = p.steps[input.step];
    if (!step) {
      throw new ValidationError(`This checklist has ${p.steps.length} steps.`, { field: "step" });
    }
    const note = input.note?.trim() || null;
    const why = input.why?.trim() || null;
    if (input.state === "done" && step.note && !note) {
      throw new ValidationError(`"${step.text}" asks for a note: write what was found or done.`, {
        field: "note",
        rule: "checklist_note_needed",
      });
    }
    if (input.state === "not_done" && !why) {
      throw new ValidationError("Say why it was not done.", {
        field: "why",
        rule: "checklist_why",
      });
    }
    const latest = p.run ? (await latestTicks(ctx.db, [p.run.id])).get(p.run.id) : undefined;
    const current = latest?.get(input.step);
    // Someone else's tick is changed only by whoever oversees it (the review of PR #298): the
    // person a record passed to continues it, and never overwrites what the earlier person did.
    if (current && current.state !== "cleared" && current.ticked_by !== p.account && !p.onBehalf) {
      if (!(await isOverseer(ctx.db, p.account, p.facts.object))) {
        throw new ForbiddenError(
          "Someone else ticked this step: only whoever oversees this checklist changes it.",
          { rule: "checklist_not_your_tick" },
        );
      }
    }
    const count = p.run
      ? await ctx.db
          .selectFrom("core_checklist_tick")
          .select(sql<number>`count(*)`.as("n"))
          .where("run_id", "=", p.run.id)
          .where("position", "=", input.step)
          .executeTakeFirst()
      : undefined;
    if (Number(count?.n ?? 0) >= TICKS_PER_STEP) {
      throw new ConflictError(
        `This step has been ticked ${TICKS_PER_STEP} times, the most one step takes. Ask whoever oversees this checklist to add a correction once it is closed.`,
        { rule: "checklist_too_many_ticks" },
      );
    }
    if (input.state === "clear" && !ticked(current)) {
      throw new ValidationError("This step is not ticked, so there is nothing to clear.", {
        field: "state",
        rule: "checklist_nothing_to_clear",
      });
    }
    if (p.make) ctx.write(p.make);
    // The record's run, whoever made it: this call a moment ago, or the minute cron meanwhile.
    const runOfRecord = sql<string>`(SELECT id FROM core_checklist_run WHERE object_type = ${p.facts.object} AND record_id = ${p.facts.id})`;
    // Whose run it is now (a shift reassigned is continued by its new person).
    ctx.write(
      ctx.db
        .updateTable("core_checklist_run")
        .set({ account_id: p.facts.account })
        .where("id", "=", runOfRecord)
        .where("state", "=", "open"),
      // Every tick is a new row; the latest counts (a clear is a `cleared` tick).
      ctx.db.insertInto("core_checklist_tick").values({
        id: newId("checklistTick"),
        run_id: runOfRecord,
        position: input.step,
        state: input.state === "clear" ? "cleared" : input.state,
        why: input.state === "not_done" ? why : null,
        note: input.state === "clear" ? null : note,
        ticked_by: p.account,
        ticked_for: p.facts.account,
        on_behalf: flagValue(p.onBehalf),
        on_behalf_why: p.onBehalf ? (input.forWhy?.trim() ?? null) : null,
        ticked_at: ctx.now,
      }),
    );
    const now = new Map([...(latest ?? new Map())].map(([k, v]) => [k, ticked(v)]));
    now.set(input.step, input.state !== "clear");
    return {
      run: p.runId,
      step: input.step,
      state: input.state,
      ticked: [...now.values()].filter(Boolean).length,
      of: p.steps.length,
    };
  },
});

export const checklistComplete = defineOperation({
  name: "checklist.complete",
  description:
    "Tool-only (a shipped pack's tool): mark the record's checklist done (a shift's, a " +
    "maintenance's), once every required step is ticked (done, or not done with why). Done is " +
    "final: nothing of it changes again, for anyone (a correction is a note whoever oversees it " +
    "adds beside it). The record's person marks their own; whoever oversees it may for them, " +
    "with why. Where the record's declaration requires it, the record can be moved on (marked " +
    "done) only after this. A person's own act.",
  input: z.object({
    ...recordInput,
    forWhy: z.string().trim().max(500).optional().describe("Marking it for someone else: why"),
  }),
  output: z.object({ run: z.string(), state: z.literal("done") }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  auditForPeople: true,
  mcp: { expose: false },
  redact: PRIVATE_INPUTS,
  auditSummary: (output) => ({ run: output.run }),
  async handler(input, ctx) {
    const p = await prepareTick(ctx, "checklist.complete", input);
    const latest = p.run ? (await latestTicks(ctx.db, [p.run.id])).get(p.run.id) : undefined;
    const left = p.steps
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => s.required && !ticked(latest?.get(i)));
    if (left.length) {
      throw new ValidationError(
        `Not every required step is ticked: ${left.map(({ s }) => s.text).join("; ")}.`,
        { rule: "checklist_incomplete", steps: left.map(({ i }) => i) },
      );
    }
    if (p.make) ctx.write(p.make);
    ctx.write(
      sql`INSERT INTO core_staff_guard (expected, actual) SELECT 1, count(*) FROM core_checklist_run WHERE id = ${p.runId} AND state = 'open'`.compile(
        ctx.db,
      ),
      ctx.db
        .updateTable("core_checklist_run")
        .set({
          state: "done",
          account_id: p.facts.account,
          closed_at: ctx.now,
          closed_by: p.account,
          closed_why: p.onBehalf ? (input.forWhy?.trim() ?? null) : null,
        })
        .where("id", "=", p.runId)
        .where("state", "=", "open"),
    );
    return { run: p.runId, state: "done" as const };
  },
});

// --- Whoever oversees ------------------------------------------------------------------------------

/**
 * The caller at the screen and the objects whose checklists they oversee (ADR 0861); refused when
 * they oversee none.
 */
async function overseerAtScreen(
  ctx: HandlerContext,
  name: string,
): Promise<{ account: string; objects: Set<string> }> {
  const account = await personAtScreen(ctx, name);
  const objects = await overseenBy(ctx.db, account, checklistObjects());
  if (!objects.size) {
    throw new ForbiddenError("Only whoever oversees a checklist reads everyone's runs of it.", {
      rule: "rostering",
    });
  }
  return { account, objects };
}

export const checklistCorrect = defineOperation({
  name: "checklist.correct",
  description:
    "Tool-only (a shipped pack's tool): add a correction beside a closed checklist run (done, " +
    "missed or cancelled): a note kept with it, never a change to its ticks. Whoever oversees the " +
    "record's checklist (its declaration's overseeing permission, or whoever rosters where it " +
    "names none). A person's own act.",
  input: z.object({
    run: z.string().min(1).max(64),
    text: z.string().trim().min(1).max(1000),
  }),
  output: z.object({ id: z.string(), run: z.string() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  redact: ["text"],
  auditForPeople: true,
  auditSummary: (output) => output,
  async handler(input, ctx) {
    const { account, objects } = await overseerAtScreen(ctx, "checklist.correct");
    const run = await ctx.db
      .selectFrom("core_checklist_run")
      .select(["id", "state", "object_type"])
      .where("id", "=", input.run)
      .executeTakeFirst();
    // A checklist done on its own (ADR 0651) is not a record's: its managers' (checklist.days).
    // A run of a record whose checklist the caller does not oversee is not there for them.
    if (!run || run.object_type === DAY_OBJECT || !objects.has(run.object_type)) {
      throw new NotFoundError("checklist run", input.run);
    }
    if (run.state === "open") {
      throw new ConflictError("This checklist is still open: tick it instead of correcting it.", {
        rule: "checklist_open",
      });
    }
    const id = newId("checklistNote");
    ctx.write(
      ctx.db.insertInto("core_checklist_note").values({
        id,
        run_id: run.id,
        text: input.text,
        written_by: account,
        written_at: ctx.now,
      }),
    );
    return { id, run: run.id };
  },
});

/** The most days one read of the runs covers, and the most runs it gives. */
const RUNS_MAX_DAYS = 62;
const RUNS_MAX = 500;

export const checklistRuns = defineOperation({
  name: "checklist.runs",
  description:
    "Tool-only (a shipped pack's tool): how checklists went, by checklist and date: every run " +
    "opening from `from` to `to` (local dates, both included, at most 62 days), each with its " +
    "record (a shift, a maintenance), its person, whether it is open, done, missed or " +
    "cancelled, how many steps were ticked, which were missed, and how many were ticked for the " +
    "person by someone else. Only the runs of records whose checklist the caller oversees (its " +
    "declaration's overseeing permission, or whoever rosters where it names none); a person's " +
    "own read. Read-only.",
  input: z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    template: z.string().min(1).max(64).optional().describe("Only this checklist's runs"),
  }),
  output: z.object({
    zone: z.string(),
    runs: z.array(
      z.object({
        id: z.string(),
        object: z.string(),
        record: z.string(),
        title: z.string(),
        template: z.object({ id: z.string(), name: z.string() }),
        state: z.enum(["open", "done", "missed", "cancelled"]),
        account: z.string().nullable(),
        name: z.string().nullable(),
        opens: z.string(),
        closes: z.string(),
        steps: z.number().int(),
        ticked: z.number().int(),
        onBehalf: z.number().int().describe("Ticks made for the person by someone who oversees it"),
        missed: z.array(z.string()).describe("The steps nobody ticked, when it was missed"),
        corrections: z.number().int(),
      }),
    ),
    truncated: z.boolean(),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  auditForPeople: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const { objects } = await overseerAtScreen(ctx, "checklist.runs");
    const from = parseLocalDate(input.from);
    const to = parseLocalDate(input.to);
    if (!from || !to) throw new ValidationError("Not a date", { field: from ? "to" : "from" });
    if (input.to < input.from) {
      throw new ValidationError("It must end on or after its first date", { field: "to" });
    }
    const days =
      (Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day)) /
        86_400_000 +
      1;
    if (days > RUNS_MAX_DAYS) {
      throw new ValidationError(`At most ${RUNS_MAX_DAYS} days at a time`, { field: "to" });
    }
    const { timezone } = await loadGeneralSettings(ctx.db);
    const start = wallClockToInstant({ ...from, hour: 0, minute: 0 }, timezone) / 1000;
    const end = wallClockToInstant({ ...addLocalDays(to, 1), hour: 0, minute: 0 }, timezone) / 1000;
    let q = ctx.db
      .selectFrom("core_checklist_run as r")
      .selectAll("r")
      .select([
        sql<number>`(SELECT count(*) FROM core_checklist_tick t WHERE t.run_id = r.id AND t.on_behalf)`.as(
          "behalf",
        ),
        sql<number>`(SELECT count(*) FROM core_checklist_note n WHERE n.run_id = r.id)`.as("notes"),
      ])
      .where("r.opens", ">=", start)
      .where("r.opens", "<", end)
      // Records' runs the caller oversees: a checklist done on its own is its managers'
      // (checklist.days), never listed here.
      .where("r.object_type", "!=", DAY_OBJECT)
      .where("r.object_type", "in", jsonList([...objects]))
      .orderBy("r.opens")
      .orderBy("r.id")
      .limit(RUNS_MAX + 1);
    if (input.template) q = q.where("r.checklist_id", "=", input.template);
    const rows = await q.execute();
    const truncated = rows.length > RUNS_MAX;
    if (truncated) rows.length = RUNS_MAX;
    // Each step's latest tick counts (a clear un-ticks it): read once for every run listed.
    const latest = await latestTicks(
      ctx.db,
      rows.map((r) => r.id),
    );
    const names = new Map<string, string>();
    const accounts = [...new Set(rows.map((r) => r.account_id).filter((a): a is string => !!a))];
    if (accounts.length) {
      for (const u of await ctx.db
        .selectFrom("core_user")
        .select(["id", "name", "email"])
        .where("id", "in", jsonList(accounts))
        .execute()) {
        names.set(u.id, u.name || u.email);
      }
    }
    const titleOf = new Map<string, string>();
    for (const object of new Set(rows.map((r) => r.object_type))) {
      const t = await titles(
        ctx,
        object,
        rows.filter((r) => r.object_type === object).map((r) => r.record_id),
      );
      for (const [id, title] of t) titleOf.set(`${object}\u0000${id}`, title);
    }
    return {
      zone: timezone,
      truncated,
      runs: rows.map((r) => {
        const steps = stepsOf(r.steps);
        let missed: number[] = [];
        try {
          missed = r.missed_steps ? (jsonColumn(r.missed_steps) as number[]) : [];
        } catch {
          missed = [];
        }
        return {
          id: r.id,
          object: r.object_type,
          record: r.record_id,
          title: titleOf.get(`${r.object_type}\u0000${r.record_id}`) ?? r.name,
          template: { id: r.checklist_id, name: r.name },
          state: r.state,
          account: r.account_id,
          name: r.account_id ? (names.get(r.account_id) ?? "a former staff member") : null,
          opens: new Date(r.opens * 1000).toISOString(),
          closes: new Date(r.closes * 1000).toISOString(),
          steps: steps.length,
          ticked: [...(latest.get(r.id)?.values() ?? [])].filter(ticked).length,
          onBehalf: Number(r.behalf),
          missed: missed.map((i) => steps[i]?.text ?? `Step ${i + 1}`),
          corrections: Number(r.notes),
        };
      }),
    };
  },
});

// --- The minute cron ------------------------------------------------------------------------------

export const checklistDueOperation = defineOperation({
  name: "checklist.due",
  description:
    "Platform use only (the minute cron, as the host), in two steps, each its own call: `close` " +
    "keeps open runs with their record's person and times and closes those past their close and " +
    "grace (missed, whoever oversees each is told once, and the record moves to its declared " +
    "missed state; or cancelled); `make` makes checklist runs for records opening within a day. " +
    "Returns what it did.",
  input: z.object({ step: z.enum(["close", "make"]) }),
  output: z.object({
    made: z.number().int(),
    missed: z.number().int(),
    cancelled: z.number().int(),
    moved: z.number().int(),
  }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => output,
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") throw new UnknownOperationError("checklist.due");
    return checklistDue(ctx, input.step);
  },
});

type DueResult = { made: number; missed: number; cancelled: number; moved: number };

/**
 * The minute cron's checklist work: `checklist.due` as the host, closing then making, each its own
 * call and only when it has work (a quiet minute writes nothing). A failure of one never holds the
 * other back: both are tried, and the first failure is raised after.
 */
export async function runChecklistDue(
  db: CrmDb,
  { floor, clock }: { floor?: GateFloor; clock?: () => Date } = {},
): Promise<DueResult> {
  const total: DueResult = { made: 0, missed: 0, cancelled: 0, moved: 0 };
  let failure: unknown = null;
  for (const step of ["close", "make"] as const) {
    const now = (clock?.() ?? new Date()).toISOString();
    try {
      if (!(await checklistWorkDue(db.query, now, step))) continue;
      const out = (await invoke(
        "checklist.due",
        { step },
        {
          actor: "automation",
          user: SYSTEM_USER,
          origin: { surface: "system", automationId: "system.checklists" },
          db,
          ...(floor ? { floor } : {}),
          ...(clock ? { clock } : {}),
        },
      )) as DueResult;
      total.made += out.made;
      total.missed += out.missed;
      total.cancelled += out.cancelled;
      total.moved += out.moved;
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return total;
}

export const checklistOperations = [
  checklistList,
  checklistGet,
  checklistWhoChoices,
  checklistSave,
  checklistForRecord,
  checklistTick,
  checklistComplete,
  checklistCorrect,
  checklistRuns,
  checklistDueOperation,
] as const;
