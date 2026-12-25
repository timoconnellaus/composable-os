// Certificates staff hold (stage 186, ADR 2460). Tool-only, as every staffing operation: called
// from a shipped pack's tool run, for the staff account the pipeline verified.
//
//   staffing.certificates.asked     anyone rostered   what the business asks for, and of whom
//   staffing.certificates.save      who rosters       add or change one (a person applies it)
//   staffing.certificates.remove    who rosters       stop asking for one
//   staffing.certificates.team      who rosters       who has what, and the classes needing a stand-in
//   staffing.certificates.person    themselves, or who rosters   one person's, with dates and files
//   staffing.certificates.hold      themselves, or who rosters   add one, or correct one unchecked
//   staffing.certificates.check     who rosters, never one's own (an admin may)
//   staffing.certificates.show      themselves        whether its name is on their own page
//   staffing.certificates.drop      themselves while unchecked, or who rosters
//   staffing.certificates.shown     anyone            the names a coach chose to show, and no more
//
// A certificate's number, its dates and its file are read by its holder and by whoever rosters,
// and by nobody else: only `shown` is open outside the staff, and it answers names.
import { sql } from "kysely";
import { z } from "zod";
import { agesOfRecords } from "../ages/index.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { availablePackRoles, packRoleKey } from "../pack-roles.ts";
import { currentStaffRoles } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { STAGED_FILE_HOURS } from "../records/files.ts";
import {
  type AskedCertificate,
  askedCertificates,
  CERTIFICATE_FILE_FIELD,
  CERTIFICATE_FILE_OBJECT,
  gapIn,
  type HeldCertificate,
  heldCertificates,
  needs,
  ROLE_NEED,
  rolesOf,
  todayOf,
} from "../staffing/certificates.ts";
import { actingAccount, certificateSettings, mayRoster } from "../staffing/rosterers.ts";
import { namesOf } from "../staffing/sets.ts";
import { rosterRange } from "../staffing/week.ts";
import { addLocalDays, parseLocalDate } from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";
import {
  accountId,
  assertPersonApplies,
  assertRosterer,
  assertShippedToolRun,
  localDate,
  objectName,
  recordId,
  requireAccount,
} from "./staffing.ts";
import { activePeople, PEOPLE_MAX, workKinds } from "./staffing-screens.ts";

/** The most certificates a business asks for. */
const ASKED_MAX = 40;
/** The most of one person's certificates kept. */
const HELD_MAX = 100;
/** How far ahead work that needs a stand-in is listed. */
const STAND_IN_DAYS = 28;

const certificateId = z.string().startsWith("crt_").max(64);
const heldId = z.string().startsWith("sct_").max(64);

const needSchema = z.object({
  object: z
    .string()
    .min(1)
    .max(81)
    .describe(`A kind of work's object (a class type), or "${ROLE_NEED}"`),
  id: z.string().min(1).max(90).describe("The kind's record, or the staff role"),
});

const askedSchema = z.object({
  id: z.string(),
  name: z.string(),
  needed: z.boolean().describe("Needed; false is nice to have, which never stops anybody"),
  lastsMonths: z.number().int().nullable(),
  needs: z.array(needSchema),
});

const askedOut = (c: AskedCertificate): z.infer<typeof askedSchema> => ({
  id: c.id,
  name: c.name,
  needed: c.needed,
  lastsMonths: c.lastsMonths,
  needs: c.needs.map((n) => ({ object: n.object, id: n.record })),
});

/** The staff roles a certificate can be asked of, as the business calls them. */
async function staffRoles(ctx: HandlerContext): Promise<{ id: string; label: string }[]> {
  const packs = await availablePackRoles(ctx.db);
  const names = currentStaffRoles();
  return [
    ...packs.map((r) => ({ id: `pack:${packRoleKey(r.name) ?? r.name}`, label: r.label })),
    ...(["member", "manager", "admin"] as const).map((id) => ({ id, label: names[id].label })),
  ];
}

/** A certificate the business still asks for, or not found. */
async function requireAsked(ctx: HandlerContext, id: string): Promise<AskedCertificate> {
  const one = (await askedCertificates(ctx.db)).find((c) => c.id === id);
  if (!one) throw new NotFoundError("certificate", id);
  return one;
}

/** A certificate's file and its dates are a person's to read and write, never an AI's. */
function assertPerson(ctx: HandlerContext, what: string): void {
  if (ctx.extension?.tool?.calledBy?.actor !== "human") {
    throw new ForbiddenError(`Only a person ${what}.`, { rule: "human_only" });
  }
}

const isAdmin = async (ctx: HandlerContext) =>
  (
    await ctx.db
      .selectFrom("core_user")
      .select("role")
      .where("id", "=", actingAccount(ctx))
      .executeTakeFirst()
  )?.role === "admin";

// --- What the business asks for -------------------------------------------------------------------

export const staffingCertificatesAsked = defineOperation({
  name: "staffing.certificates.asked",
  description:
    "Tool-only (a shipped pack's tool): the certificates the business asks its staff for (first " +
    "aid, a working with children check): each one's name, whether it is needed or nice to have, " +
    "how many months it lasts and who needs it (kinds of work, staff roles). For someone who " +
    "rosters, also the kinds of work and roles to choose from, each kind with whether it is for " +
    "children only. Read-only.",
  input: z.object({}),
  output: z.object({
    certificates: z.array(askedSchema),
    rosters: z.boolean(),
    maySet: z.boolean().describe("The reader may change what one that has run out does (an admin)"),
    rule: z.enum(["warn", "block"]).describe("What one that has run out does"),
    remindDays: z.array(z.number().int()),
    kinds: z.array(
      z.object({
        object: z.string(),
        objectLabel: z.string(),
        id: z.string(),
        name: z.string(),
        children: z.boolean().describe("Its ages are all under 18"),
      }),
    ),
    roles: z.array(z.object({ id: z.string(), label: z.string() })),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.asked");
    const rosters = await mayRoster(ctx);
    const { rule, remindDays } = await certificateSettings(ctx.db);
    const certificates = (await askedCertificates(ctx.db)).map(askedOut);
    const base = { certificates, rosters, maySet: await isAdmin(ctx), rule, remindDays };
    if (!rosters) return { ...base, kinds: [], roles: [] };
    const { kinds } = await workKinds(ctx);
    const children = new Set<string>();
    for (const name of new Set(kinds.map((k) => k.object))) {
      const object = getObject(name);
      if (!object) continue;
      const ids = kinds.filter((k) => k.object === name).map((k) => k.id);
      for (const [id, { own }] of await agesOfRecords(ctx.db, object, ids)) {
        if (own?.to !== null && own?.to !== undefined && (own.in === "months" || own.to < 18)) {
          children.add(`${name}\u0000${id}`);
        }
      }
    }
    return {
      ...base,
      kinds: kinds.map((k) => ({ ...k, children: children.has(`${k.object}\u0000${k.id}`) })),
      roles: await staffRoles(ctx),
    };
  },
});

export const staffingCertificatesSave = defineOperation({
  name: "staffing.certificates.save",
  description:
    "Tool-only (a shipped pack's tool): add a certificate the business asks its staff for, or " +
    "change one: its name, whether it is needed (or nice to have), how many months it lasts and " +
    "who needs it (kinds of work and staff roles; the whole list each time). Someone who rosters; " +
    "an AI's request waits for a person. Nobody is taken off work they already have.",
  input: z.object({
    id: certificateId.optional().describe("Left out: a new one"),
    name: z.string().trim().min(1).max(80),
    needed: z.boolean(),
    lastsMonths: z.number().int().min(1).max(240).nullable(),
    needs: z.array(needSchema).max(300),
  }),
  output: askedSchema,
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.save");
    await assertRosterer(ctx, "say which certificates are asked for");
    assertPersonApplies(ctx, "Saying which certificates are asked for");
    const asked = await askedCertificates(ctx.db);
    const before = input.id ? asked.find((c) => c.id === input.id) : undefined;
    if (input.id && !before) throw new NotFoundError("certificate", input.id);
    if (asked.some((c) => c.id !== input.id && c.name.toLowerCase() === input.name.toLowerCase())) {
      throw new ConflictError(`You already ask for ${input.name}.`, {
        rule: "certificate_name",
        field: "name",
      });
    }
    if (!before && asked.length >= ASKED_MAX) {
      throw new ValidationError(`A business asks for at most ${ASKED_MAX} certificates`, {
        rule: "too_many",
      });
    }
    const wanted = [...new Map(input.needs.map((n) => [`${n.object}\u0000${n.id}`, n])).values()];
    // One already kept is not looked up again: a class type since put in the Trash stays on it.
    const kept = new Set(before?.needs.map((n) => `${n.object}\u0000${n.record}`));
    const fresh = wanted.filter((n) => !kept.has(`${n.object}\u0000${n.id}`));
    if (fresh.length) {
      const known = new Set([
        ...(await workKinds(ctx)).kinds.map((k) => `${k.object}\u0000${k.id}`),
        ...(await staffRoles(ctx)).map((r) => `${ROLE_NEED}\u0000${r.id}`),
      ]);
      const stranger = fresh.find((n) => !known.has(`${n.object}\u0000${n.id}`));
      if (stranger) throw new NotFoundError(stranger.object, stranger.id);
    }
    const id = before?.id ?? newId("certificate");
    if (before) {
      ctx.write(
        ctx.db
          .updateTable("core_certificate")
          .set({
            name: input.name,
            needed: input.needed,
            lasts_months: input.lastsMonths,
            updated_at: ctx.now,
            updated_by: actingAccount(ctx),
          })
          .where("id", "=", id),
        ctx.db.deleteFrom("core_certificate_need").where("certificate_id", "=", id),
      );
    } else {
      ctx.write(
        ctx.db.insertInto("core_certificate").values({
          id,
          name: input.name,
          needed: input.needed,
          lasts_months: input.lastsMonths,
          created_at: ctx.now,
          updated_at: ctx.now,
          updated_by: actingAccount(ctx),
        }),
      );
    }
    if (wanted.length) {
      ctx.write(
        ctx.db
          .insertInto("core_certificate_need")
          .values(
            wanted.map((n) => ({ certificate_id: id, object_type: n.object, record_id: n.id })),
          ),
      );
    }
    const out = {
      id,
      name: input.name,
      needed: input.needed,
      lastsMonths: input.lastsMonths,
      needs: wanted,
    };
    ctx.recordChange({
      object: "certificate",
      id,
      action: before ? "update" : "create",
      ...(before ? { before: askedOut(before) } : {}),
      after: out,
    });
    return out;
  },
});

export const staffingCertificatesRemove = defineOperation({
  name: "staffing.certificates.remove",
  description:
    "Tool-only (a shipped pack's tool): stop asking for a certificate. Nobody needs it from then " +
    "on, and nobody is reminded of it; what people hold of it is kept, and asking for one of the " +
    "same name again starts afresh. Someone who rosters; an AI's request waits for a person.",
  input: z.object({ id: certificateId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.remove");
    await assertRosterer(ctx, "say which certificates are asked for");
    assertPersonApplies(ctx, "Saying which certificates are asked for");
    const before = await requireAsked(ctx, input.id);
    ctx.write(
      ctx.db
        .updateTable("core_certificate")
        .set({ removed_at: ctx.now, updated_at: ctx.now, updated_by: actingAccount(ctx) })
        .where("id", "=", input.id),
    );
    ctx.recordChange({
      object: "certificate",
      id: input.id,
      action: "delete",
      before: askedOut(before),
    });
    return { id: input.id };
  },
});

export const staffingCertificatesStart = defineOperation({
  name: "staffing.certificates.start",
  description:
    "Ask staff for some certificates by name (First aid, CPR), none of them needed yet, so nobody " +
    "is warned about or stopped by one. A name already asked for is left as it is. What a new " +
    "business starts with; who needs each is said afterwards. Admins only.",
  input: z.object({ names: z.array(z.string().trim().min(1).max(80)).min(1).max(10) }),
  output: z.object({ added: z.array(z.string()) }),
  permission: "settings:manage",
  risk: "write",
  mcp: { expose: false },
  async handler(input, ctx) {
    const asked = await askedCertificates(ctx.db);
    const taken = new Set(asked.map((c) => c.name.toLowerCase()));
    const added: string[] = [];
    for (const name of input.names) {
      if (taken.has(name.toLowerCase()) || asked.length + added.length >= ASKED_MAX) continue;
      taken.add(name.toLowerCase());
      added.push(name);
      const id = newId("certificate");
      ctx.write(
        ctx.db.insertInto("core_certificate").values({
          id,
          name,
          needed: false,
          lasts_months: null,
          created_at: ctx.now,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        }),
      );
      ctx.recordChange({
        object: "certificate",
        id,
        action: "create",
        after: { id, name, needed: false, lastsMonths: null, needs: [] },
      });
    }
    return { added };
  },
});

// --- Who has what ---------------------------------------------------------------------------------

const stateSchema = z
  .enum(["fine", "soon", "ran_out", "missing", "unchecked", "not_started"])
  .describe(
    "fine; soon (it ends within the first reminder's days); ran_out; missing (none on file); " +
      "unchecked (waiting for whoever rosters to check it); not_started",
  );

const standingSchema = z.object({
  certificate: z.string(),
  name: z.string(),
  needed: z.boolean().describe("This person needs it; false is nice to have"),
  state: stateSchema,
  until: z.string().nullable().describe("The last day it covers, or null when it doesn't end"),
});
type Standing = z.infer<typeof standingSchema>;

/** How one person stands on one certificate on `today`. */
function standing(
  certificate: AskedCertificate,
  needed: boolean,
  held: readonly HeldCertificate[],
  today: string,
  soon: string,
): Standing {
  const base = { certificate: certificate.id, name: certificate.name, needed };
  const gap = gapIn(certificate, held, today, today);
  if (gap) return { ...base, state: gap.state, until: gap.state === "ran_out" ? gap.date : null };
  const covering = held.filter(
    (h) =>
      h.certificate === certificate.id &&
      h.checked &&
      (h.from === null || h.from <= today) &&
      (h.until === null || h.until >= today),
  );
  // The latest to end of those that cover today.
  const until = covering.some((h) => h.until === null)
    ? null
    : (covering
        .map((h) => h.until as string)
        .sort()
        .at(-1) ?? null);
  return { ...base, state: until !== null && until <= soon ? "soon" : "fine", until };
}

/** The local date `days` after `date`. */
export function dateAfter(date: string, days: number): string {
  const from = parseLocalDate(date);
  if (!from) return date;
  const to = addLocalDays(from, days);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${to.year}-${two(to.month)}-${two(to.day)}`;
}

/** The kinds of work each of `accounts` is marked for. */
async function kindsOf(ctx: HandlerContext, accounts: readonly string[]) {
  const out = new Map<string, { object: string; id: string }[]>();
  if (!accounts.length) return out;
  const rows = await ctx.db
    .selectFrom("core_staff_qualification")
    .select(["account_id", "kind_object", "kind_record"])
    .where("account_id", "in", jsonList([...accounts]))
    .execute();
  for (const r of rows) {
    const list = out.get(r.account_id) ?? [];
    list.push({ object: r.kind_object, id: r.kind_record });
    out.set(r.account_id, list);
  }
  return out;
}

/** The work ahead of `account` (everybody's when left out) that a certificate is missing for. */
async function standIns(ctx: HandlerContext, account?: string) {
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  const { shifts } = await rosterRange(
    ctx,
    { from: now, to: now + STAND_IN_DAYS * 86_400, account },
    actingAccount(ctx),
    { warnings: true, uncoveredDays: 0 },
  );
  return {
    shifts,
    needing: shifts.flatMap((s) => {
      const why = (s.warnings ?? []).filter((w) => w.code === "certificate");
      if (!why.length || !s.account) return [];
      return [
        {
          object: s.object,
          id: s.id,
          title: s.title,
          startsAt: s.startsAt,
          endsAt: s.endsAt,
          account: s.account,
          name: s.name ?? "",
          why: why.map((w) => w.message),
        },
      ];
    }),
  };
}

const standInSchema = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  account: z.string(),
  name: z.string(),
  why: z.array(z.string()),
});

/** Whether `account` needs `c`: by its role, or a kind it is marked for or is on ahead. */
const needsIt = (
  c: AskedCertificate,
  role: string | undefined,
  kinds: readonly { object: string; id: string }[],
) => c.needed && (needs(c, role, null) || kinds.some((k) => needs(c, role, k)));

export const staffingCertificatesTeam = defineOperation({
  name: "staffing.certificates.team",
  description:
    "Tool-only (a shipped pack's tool): how the staff stand on the certificates the business asks " +
    "for: per person, each one they need or hold and whether it is fine, runs out soon, ran out, " +
    "is missing or waits to be checked; and the work in the next four weeks whose person lacks one " +
    "it needs, to find a stand-in. Someone who rosters. No numbers or files. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        certificates: z.array(standingSchema),
      }),
    ),
    standIns: z.array(standInSchema),
    truncated: z.boolean(),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.team");
    assertPerson(ctx, "reads when somebody's certificates end");
    await assertRosterer(ctx, "read the staff's certificates");
    const asked = await askedCertificates(ctx.db);
    if (!asked.length) return { people: [], standIns: [], truncated: false };
    const { people, truncated } = await activePeople(ctx, PEOPLE_MAX);
    const accounts = people.map((p) => p.account);
    const today = await todayOf(ctx);
    const { remindDays } = await certificateSettings(ctx.db);
    const soon = dateAfter(today, remindDays[0] ?? 0);
    const roles = await rolesOf(ctx.db, accounts);
    const marked = await kindsOf(ctx, accounts);
    const held = await heldCertificates(
      ctx.db,
      accounts,
      asked.map((c) => c.id),
    );
    const { shifts, needing } = await standIns(ctx);
    const onAhead = new Map<string, { object: string; id: string }[]>();
    for (const s of shifts) {
      if (!s.account || !s.kind) continue;
      onAhead.set(s.account, [...(onAhead.get(s.account) ?? []), s.kind]);
    }
    const out = people.map((p) => {
      const mine = held.get(p.account) ?? [];
      const kinds = [...(marked.get(p.account) ?? []), ...(onAhead.get(p.account) ?? [])];
      return {
        ...p,
        certificates: asked.flatMap((c) => {
          const needed = needsIt(c, roles.get(p.account), kinds);
          if (!needed && !mine.some((h) => h.certificate === c.id)) return [];
          return [standing(c, needed, mine, today, soon)];
        }),
      };
    });
    return { people: out, standIns: needing, truncated };
  },
});

const heldSchema = z.object({
  id: z.string(),
  certificate: z.string(),
  name: z.string(),
  number: z.string().nullable(),
  from: z.string().nullable(),
  until: z.string().nullable(),
  file: z
    .object({ id: z.string(), name: z.string(), type: z.string() })
    .nullable()
    .describe("Served by /api/files/<id> to its holder and whoever rosters"),
  shown: z.boolean().describe("Its holder shows its name on their own page"),
  checkedBy: z.string().nullable().describe("Who checked it, by name; null: nobody has yet"),
  checkedAt: z.string().nullable(),
});

export const staffingCertificatesPerson = defineOperation({
  name: "staffing.certificates.person",
  description:
    "Tool-only (a shipped pack's tool): one member of staff's certificates: how they stand on each " +
    "the business asks of them, everything they hold (number, dates, file, who checked it), and " +
    "their work ahead that needs a stand-in. A person's own; someone who rosters reads anybody's. " +
    "Only for a person at the screen, and a read of somebody else's is recorded. Read-only.",
  input: z.object({ account: accountId.optional().describe("Left out: your own") }),
  output: z.object({
    account: z.string(),
    name: z.string(),
    own: z.boolean(),
    mayCheck: z.boolean().describe("The reader may say these are checked"),
    standing: z.array(standingSchema),
    held: z.array(heldSchema),
    asked: z.array(askedSchema.pick({ id: true, name: true, lastsMonths: true })),
    standIns: z.array(standInSchema),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.person");
    assertPerson(ctx, "reads a certificate's dates, number and file");
    const me = actingAccount(ctx);
    const account = input.account ?? me;
    const own = account === me;
    const rosters = await mayRoster(ctx);
    if (!own) {
      if (!rosters) await assertRosterer(ctx, "read someone else's certificates");
      await requireAccount(ctx, account);
      ctx.auditRead?.({ certificatesOf: account });
    }
    const asked = await askedCertificates(ctx.db);
    const today = await todayOf(ctx);
    const { remindDays } = await certificateSettings(ctx.db);
    const soon = dateAfter(today, remindDays[0] ?? 0);
    const role = (await rolesOf(ctx.db, [account])).get(account);
    const { shifts, needing } = await standIns(ctx, account);
    const kinds = [
      ...((await kindsOf(ctx, [account])).get(account) ?? []),
      ...shifts.flatMap((s) => (s.kind ? [s.kind] : [])),
    ];
    const rows = await ctx.db
      .selectFrom("core_staff_certificate as h")
      .innerJoin("core_certificate as c", "c.id", "h.certificate_id")
      .leftJoin("core_record_file as f", (join) =>
        join
          .onRef("f.id", "=", "h.file_id")
          .on("f.object_type", "=", CERTIFICATE_FILE_OBJECT)
          .onRef("f.record_id", "=", "h.id"),
      )
      .select([
        "h.id",
        "h.certificate_id",
        "c.name",
        "h.number",
        "h.from_date",
        "h.until_date",
        "h.shown",
        "h.checked_by",
        "h.checked_at",
        "f.id as file",
        "f.name as file_name",
        "f.type as file_type",
      ])
      .where("h.account_id", "=", account)
      .where("c.removed_at", "is", null)
      .orderBy(sql`lower(c.name)`)
      .orderBy(sql`h.until_date DESC NULLS FIRST`)
      .orderBy("h.id")
      .limit(HELD_MAX)
      .execute();
    const names = await namesOf(ctx, [
      account,
      ...rows.flatMap((r) => (r.checked_by ? [r.checked_by] : [])),
    ]);
    const held: HeldCertificate[] = rows.map((r) => ({
      id: r.id,
      account,
      certificate: r.certificate_id,
      from: r.from_date,
      until: r.until_date,
      checked: r.checked_at !== null,
    }));
    return {
      account,
      name: names.get(account) ?? "",
      own,
      mayCheck: rosters && (!own || (await isAdmin(ctx))),
      standing: asked.map((c) => standing(c, needsIt(c, role, kinds), held, today, soon)),
      held: rows.map((r) => ({
        id: r.id,
        certificate: r.certificate_id,
        name: r.name,
        number: r.number,
        from: r.from_date,
        until: r.until_date,
        file: r.file ? { id: r.file, name: r.file_name ?? "", type: r.file_type ?? "" } : null,
        shown: r.shown,
        checkedBy: r.checked_by ? (names.get(r.checked_by) ?? "Someone who has left") : null,
        checkedAt: r.checked_at,
      })),
      asked: asked.map((c) => ({ id: c.id, name: c.name, lastsMonths: c.lastsMonths })),
      standIns: needing,
    };
  },
});

// --- Adding and checking one ----------------------------------------------------------------------

/** One a person holds, or not found; refused as not found to anybody who may not read it. */
async function requireHeld(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_staff_certificate")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("staffCertificate", id);
  if (row.account_id !== actingAccount(ctx) && !(await mayRoster(ctx))) {
    throw new NotFoundError("staffCertificate", id);
  }
  return row;
}

const deleteFile = (ctx: HandlerContext, held: string) =>
  ctx.db
    .deleteFrom("core_record_file")
    .where("object_type", "=", CERTIFICATE_FILE_OBJECT)
    .where("record_id", "=", held);

/** Attaches the caller's own waiting upload to a held certificate, as a record's file field does. */
async function attachFile(ctx: HandlerContext, held: string, file: string): Promise<void> {
  const uploader = actingAccount(ctx);
  const since = new Date(Date.parse(ctx.now) - STAGED_FILE_HOURS * 3_600_000).toISOString();
  const waiting = sql<boolean>`id = ${file} AND attached_at IS NULL AND uploaded_by = ${uploader} AND created_at >= ${since}`;
  const found = await ctx.db
    .selectFrom("core_record_file")
    .select("id")
    .where(waiting)
    .executeTakeFirst();
  if (!found) {
    throw new ValidationError("No file of yours is waiting to be attached: upload it again", {
      field: "file",
      rule: "file_not_found",
    });
  }
  ctx.write(
    sql`INSERT INTO core_record_file_guard (rule, ok) SELECT 'attach', (SELECT count(*) = 1 FROM core_record_file WHERE ${waiting})`.compile(
      ctx.db,
    ),
    ctx.db
      .updateTable("core_record_file")
      .set({
        object_type: CERTIFICATE_FILE_OBJECT,
        record_id: held,
        field: CERTIFICATE_FILE_FIELD,
        attached_at: ctx.now,
      })
      .where(waiting),
  );
}

/** What a change of one says in the audit log: never its number, its dates or its file's name. */
const heldChange = (row: { account_id: string; certificate_id: string }) => ({
  account: row.account_id,
  certificate: row.certificate_id,
});

export const staffingCertificatesHold = defineOperation({
  name: "staffing.certificates.hold",
  description:
    "Tool-only (a shipped pack's tool): add a certificate a member of staff holds (its number, the " +
    "dates it covers and a photo or file of it the caller uploaded), or correct one nobody has " +
    "checked yet. A person's own, or anybody's for someone who rosters, who is then the one who " +
    "checked it. One a person adds for themselves counts once somebody who rosters has checked it. " +
    "A new one is added beside the old, which counts until it ends. Only a person.",
  input: z.object({
    id: heldId.optional().describe("Left out: a new one"),
    account: accountId.optional().describe("Whose; left out: your own"),
    certificate: certificateId,
    number: z.string().trim().min(1).max(80).nullable().default(null),
    from: localDate.nullable().default(null),
    until: localDate.nullable().default(null),
    file: z
      .string()
      .startsWith("fil_")
      .max(64)
      .nullable()
      .optional()
      .describe("A file you uploaded; null takes the old one away; left out keeps it"),
  }),
  output: z.object({ id: z.string(), checked: z.boolean() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  auditRedact: ["number", "from", "until"],
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.hold");
    assertPerson(ctx, "adds a certificate");
    const me = actingAccount(ctx);
    const account = input.account ?? me;
    const rosters = await mayRoster(ctx);
    if (account !== me) await assertRosterer(ctx, "add someone else's certificate");
    await requireAccount(ctx, account);
    await requireAsked(ctx, input.certificate);
    for (const field of ["from", "until"] as const) {
      const date = input[field];
      if (date && !parseLocalDate(date)) {
        throw new ValidationError("That date does not exist", { field });
      }
    }
    if (input.from && input.until && input.until < input.from) {
      throw new ValidationError("It ends before it starts", { field: "until" });
    }
    const checked = rosters && (account !== me || (await isAdmin(ctx)));
    const values = {
      certificate_id: input.certificate,
      number: input.number,
      from_date: input.from,
      until_date: input.until,
      checked_by: checked ? me : null,
      checked_at: checked ? ctx.now : null,
      reminded: "[]",
      updated_at: ctx.now,
    };
    if (input.id) {
      const row = await requireHeld(ctx, input.id);
      if (row.account_id !== account) throw new NotFoundError("staffCertificate", input.id);
      // What was checked stays as it was checked, but for whoever may check it again.
      if (row.checked_at !== null && !checked) {
        throw new ConflictError("It has been checked, so it can't be changed. Add the new one.", {
          rule: "certificate_checked",
        });
      }
      if (input.file !== undefined) ctx.write(deleteFile(ctx, row.id));
      if (input.file) await attachFile(ctx, row.id, input.file);
      ctx.write(
        ctx.db
          .updateTable("core_staff_certificate")
          .set({ ...values, ...(input.file !== undefined ? { file_id: input.file } : {}) })
          .where("id", "=", row.id),
      );
      ctx.recordChange({
        object: "staffCertificate",
        id: row.id,
        action: "update",
        after: heldChange({ account_id: account, certificate_id: input.certificate }),
        restricted: true,
      });
      return { id: row.id, checked };
    }
    const count = await ctx.db
      .selectFrom("core_staff_certificate")
      .select(sql<number>`count(*)`.as("n"))
      .where("account_id", "=", account)
      .executeTakeFirst();
    if (Number(count?.n ?? 0) >= HELD_MAX) {
      throw new ValidationError(`At most ${HELD_MAX} certificates are kept for one person`, {
        rule: "too_many",
      });
    }
    const id = newId("staffCertificate");
    ctx.write(
      ctx.db.insertInto("core_staff_certificate").values({
        id,
        account_id: account,
        file_id: input.file ?? null,
        added_by: me,
        added_at: ctx.now,
        ...values,
      }),
    );
    if (input.file) await attachFile(ctx, id, input.file);
    ctx.recordChange({
      object: "staffCertificate",
      id,
      action: "create",
      after: heldChange({ account_id: account, certificate_id: input.certificate }),
      restricted: true,
    });
    return { id, checked };
  },
});

export const staffingCertificatesCheck = defineOperation({
  name: "staffing.certificates.check",
  description:
    "Tool-only (a shipped pack's tool): say you have checked a certificate a member of staff holds, " +
    "so it counts, or that it no longer does. Someone who rosters, never for their own (an admin " +
    "may). Only a person.",
  input: z.object({ id: heldId, checked: z.boolean().default(true) }),
  output: z.object({ id: z.string(), checked: z.boolean() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.check");
    assertPerson(ctx, "says a certificate is checked");
    await assertRosterer(ctx, "check a certificate");
    const row = await requireHeld(ctx, input.id);
    if (row.account_id === actingAccount(ctx) && !(await isAdmin(ctx))) {
      throw new ForbiddenError("Somebody else checks yours.", { rule: "own_certificate" });
    }
    ctx.write(
      ctx.db
        .updateTable("core_staff_certificate")
        .set({
          checked_by: input.checked ? actingAccount(ctx) : null,
          checked_at: input.checked ? ctx.now : null,
          updated_at: ctx.now,
        })
        .where("id", "=", row.id),
    );
    ctx.recordChange({
      object: "staffCertificate",
      id: row.id,
      action: "update",
      after: { ...heldChange(row), checked: input.checked },
      restricted: true,
    });
    return { id: row.id, checked: input.checked };
  },
});

export const staffingCertificatesShow = defineOperation({
  name: "staffing.certificates.show",
  description:
    "Tool-only (a shipped pack's tool): whether a certificate of your own is named on your page. " +
    "Members read its name and nothing else, and only while it is checked and in date. Only the " +
    "person it belongs to.",
  input: z.object({ id: heldId, shown: z.boolean() }),
  output: z.object({ id: z.string(), shown: z.boolean() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.show");
    assertPerson(ctx, "chooses what is on their page");
    const row = await requireHeld(ctx, input.id);
    if (row.account_id !== actingAccount(ctx)) {
      throw new ForbiddenError("Only they choose what is on their page.", {
        rule: "own_certificate",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_staff_certificate")
        .set({ shown: input.shown, updated_at: ctx.now })
        .where("id", "=", row.id),
    );
    return { id: row.id, shown: input.shown };
  },
});

export const staffingCertificatesDrop = defineOperation({
  name: "staffing.certificates.drop",
  description:
    "Tool-only (a shipped pack's tool): delete a certificate a member of staff holds, with its " +
    "file. Their own while nobody has checked it, or anybody's for someone who rosters. It can't " +
    "be brought back. Only a person.",
  input: z.object({ id: heldId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "staffing.certificates.drop");
    assertPerson(ctx, "deletes a certificate");
    const row = await requireHeld(ctx, input.id);
    if (row.checked_at !== null && !(await mayRoster(ctx))) {
      throw new ForbiddenError("It has been checked, so whoever rosters deletes it.", {
        rule: "certificate_checked",
      });
    }
    ctx.write(
      deleteFile(ctx, row.id),
      ctx.db.deleteFrom("core_staff_certificate").where("id", "=", row.id),
    );
    ctx.recordChange({
      object: "staffCertificate",
      id: row.id,
      action: "delete",
      before: heldChange(row),
      restricted: true,
    });
    return { id: row.id };
  },
});

// --- What a member reads --------------------------------------------------------------------------

export const staffingCertificatesShown = defineOperation({
  name: "staffing.certificates.shown",
  description:
    "Tool-only (a shipped pack's tool): the names of the certificates a member of staff chose to " +
    "show on their page, by their staff profile (a coach). Only ones somebody has checked and that " +
    "are in date today; never a date, a number, a file or whether one is missing. Read-only.",
  input: z.object({
    object: objectName.describe("The staff profile's object"),
    ids: z.array(recordId).min(1).max(50),
  }),
  output: z.object({
    items: z.array(z.object({ id: z.string(), names: z.array(z.string()) })),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.principal.kind === "staff") {
      await assertShippedToolRun(ctx, "staffing.certificates.shown");
    }
    // Only an object whose records name the people who work shifts.
    const profile = listObjects().find((o) => o.staffed?.who.object === input.object)?.staffed?.who;
    const object = getObject(input.object);
    const column = object?.fields.find((f) => f.name === profile?.account)?.column;
    const table = object ? objectTableOf(object.name) : undefined;
    if (!object || !column || !table) throw new NotFoundError("object", input.object);
    // Those the caller may read, and no others.
    const seen = await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .select("id")
      .where("id", "in", jsonList(input.ids))
      .execute();
    const ids = seen.map((r) => String((r as { id: unknown }).id));
    if (!ids.length) return { items: [] };
    const today = await todayOf(ctx);
    const rows = await sql<{ id: string; name: string }>`
      SELECT DISTINCT p.id, c.name FROM ${sql.table(table)} p
      JOIN core_user u ON u.id = p.${sql.ref(column)} AND u.deactivated_at IS NULL
      JOIN core_staff_certificate h ON h.account_id = u.id AND h.shown AND h.checked_at IS NOT NULL
        AND (h.from_date IS NULL OR h.from_date <= ${today}::date)
        AND (h.until_date IS NULL OR h.until_date >= ${today}::date)
      JOIN core_certificate c ON c.id = h.certificate_id AND c.removed_at IS NULL
      WHERE p.id IN ${jsonList(ids)} ORDER BY c.name`.execute(ctx.db);
    return {
      items: ids.map((id) => ({
        id,
        names: rows.rows.filter((r) => r.id === id).map((r) => r.name),
      })),
    };
  },
});

export const staffingCertificateOperations = [
  staffingCertificatesAsked,
  staffingCertificatesSave,
  staffingCertificatesRemove,
  staffingCertificatesStart,
  staffingCertificatesTeam,
  staffingCertificatesPerson,
  staffingCertificatesHold,
  staffingCertificatesCheck,
  staffingCertificatesShow,
  staffingCertificatesDrop,
  staffingCertificatesShown,
] as const;
