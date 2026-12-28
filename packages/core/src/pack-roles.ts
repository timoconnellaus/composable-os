// Pack roles (stage 27, ADR 0436): a fixed staff role a pack declares (`roles` in its manifest),
// such as Ticketing's door role, which an admin gives to a staff account.
//
// A role is named by its key (ADR 0990): packs that declare a role with the same key (Bookings'
// `staffmember` and Programs' `staffmember`) contribute to one role, whose holder gets what each installed
// pack's part gives, added up, and each part's limits on that pack's records. Stored as
// `<pack>.<key>` (`bookings.staffmember`), any pack's spelling of the key names the same role: a holder
// keeps it while any installed pack declares the key. An admin sees one role per key, under the
// label every pack gives it (the release refuses two different roles under one label).
//
// A staff account's permissions come from its role (admin, member, viewer; principals.ts), and
// every one of those roles reads every record. A pack role is the one way for an account to hold
// less: while `core_user.pack_role` is set, the account may call exactly
//   - the tools of that pack whose declared permission the role lists, and
//   - `record.get` and `record.list` on the objects of that pack the role lists, and
//   - `screens.mine`, the screens of the admin it may open (stage 47, ADR 0660),
//   - its own read-and-understood list and confirmations (`ack.mine`, `ack.confirm`, ADR 0702),
//   - its own Today (`today.get`, `today.rows`, stage 60, ADR 0874): the items it may see,
//     each gated by what the account could already call,
//   - the published versions of objects every staff account reads (`staffRead`: a procedure),
//     through `content.staffGet`, `content.staffList` and `content.search` (ADR 0701), and of no
//     other object,
//   - a shipped pack's tools open to every staff account (`anyStaff`, ADR 0652), whose host
//     operation decides by its own rule (Daily checklists: the checklist's "who may do it"),
// and is refused every other operation, by the pipeline, before its input is looked at. Its own
// `role` grants nothing while the pack role is held.
//
// The pipeline reads the column on every staff call (one statement, with the manifests of the packs
// declaring its key), rather than trusting what an adapter put in `ActingUser`: an account built from a
// `core_user` row anywhere (MCP, the assistant, run-as, approvals) is held to it all the same.
// An unknown role, or one whose key no installed, active and shipped pack declares, holds nothing.
//
// Roles and grants add up (ADR 0600): an account holding a pack role may also be granted pack
// permissions a pack declares grantable (Bookings' `bookings:desk`), and the few core permissions
// core declares grantable to such an account (`FIXED_ROLE_CORE_GRANTS`: `people:cards`,
// `agreements:desk`), never another core permission.
// Each call is allowed by one authority, decided here (`staffAuthority`): a grant that opens the
// tool, else the pack role. The role's limits (today's records only, ADR 0553; the People its
// holder looks after, ADR 0889; the records that name its holder, ADR 0755) bind what the role
// gives and nothing else, and the pipeline carries them only on a call the role allowed.
import { type CoreDatabase, type CrmDb, jsonColumn } from "@composable-os/db";
import type { DeviceRoleManifest, ExtensionManifest, RoleManifest } from "@composable-os/sdk";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { allowsAudience, audiencesOf } from "./audiences.ts";
import { getObject } from "./fields/index.ts";
import type { AnyOperation } from "./operation.ts";
import type { LooksAfter, LooksAfterLimit, LooksAfterTeam } from "./pack-role-looks-after.ts";
import type { MineLimit, MineReach } from "./pack-role-mine.ts";
import { limitedLists } from "./pack-role-today.ts";
import {
  FIXED_ROLE_CORE_GRANTS,
  holdsPermission,
  type Role,
  staffPrincipal,
} from "./principals.ts";
import { inProductWords } from "./product.ts";

/**
 * One installed pack's part of a pack role (ADR 0990): its limits, which hold on that pack's
 * tools. A role only one pack declares has one part.
 */
export interface PackRolePart {
  readonly extension: string;
  readonly today?: import("./pack-role-today.ts").TodayLimits;
  readonly looksAfter?: LooksAfter;
  readonly mine?: Readonly<Record<string, MineReach>>;
}

/** A pack role as an account holds it: every installed pack's part of it, added up (ADR 0990). */
export interface HeldPackRole {
  /** `<extension>.<role>`, as stored on the account. */
  readonly name: string;
  /** The stored name's pack. */
  readonly extension: string;
  /** The role's key (`staffmember`): what names it, whichever pack's spelling is stored. */
  readonly key?: string;
  /** The installed packs declaring it, each with its limits; absent: the one pack, `extension`. */
  readonly parts?: readonly PackRolePart[];
  readonly label: string;
  /** Tool permissions (`<extension>:<word>`) the role holds, from every part. */
  readonly permissions: readonly string[];
  /** Objects (`<extension>.<object>`) whose records the role may read, from every part. */
  readonly read: readonly string[];
  /** A part lets the holder find anyone by name and read their basics (stage 79). */
  readonly people?: "basics";
  /** A part lets the holder upload a file for its tools to attach to a record (ADR 0834). */
  readonly uploads?: true;
  /** Objects whose records the role makes or changes itself, every part's (ADR 1001). */
  readonly writes?: Readonly<Record<string, import("./pack-role-writes.ts").WriteReach>>;
  // Its limits, every part's together (each names its own pack's objects). A call of one part's
  // pack's tool carries that part's alone (`limitsOn`).
  /** Objects reached only on the organisation's local today, by the datetime path (ADR 0553). */
  readonly today?: import("./pack-role-today.ts").TodayLimits;
  /** Objects reached only for the People the holder looks after, and the teams saying so (ADR 0889). */
  readonly looksAfter?: LooksAfter;
  /** Objects reached only through a live record naming the holder, and how (ADR 0755). */
  readonly mine?: Readonly<Record<string, MineReach>>;
}

/**
 * The core reads a pack role reaches when one of its parts declares `people: "basics"` (stage 79,
 * ADR 1000 note): finding anyone on file by name or email, and one person's basics (name, email,
 * primary phone, what they hold without prices, their bookings; their notes only for the People its holder looks
 * after). Nothing else of a Person: no list, record, history, payments or agreements.
 */
export const PACK_ROLE_PEOPLE: readonly string[] = ["person.find", "person.basics"];

/**
 * A person's texts, to read (stage 98, ADR 1320 as amended on 2026-12-22): reached by a pack role
 * that reads anyone's basics and is limited to the People its holder looks after (a coach, ADR
 * 0889), and by no other. `text.thread` holds the limit itself: a person its holder does not look
 * after is not found. Never the list of people with texts, a send or a saved message.
 */
export const PACK_ROLE_TEXTS: readonly string[] = ["text.thread"];

/**
 * Private chats with the People its holder looks after (stage 159, ADR 2194): for a role that
 * reads their texts. Each operation holds the limit itself: a chat with anyone else is not found.
 */
export const PACK_ROLE_CHATS: readonly string[] = [
  "chat.list",
  "chat.get",
  "chat.send",
  "chat.markRead",
  "chat.report",
];

/**
 * The People a record names, by name and primary phone (`record.contacts`, the owner's decision
 * of 2026-12-10): reached by a pack role only on an object whose "mine" reach (ADR 0755) declares
 * its `contacts` (Jobs' crew: a job's customer and tenant), for a record it reaches.
 */
export const PACK_ROLE_CONTACTS = "record.contacts";

/**
 * Whether the people on a record can all work at some times (`staffing.fit`, ADR 1780): reached by
 * a pack role only for a record (`together`) of an object its "mine" reach (ADR 0755) covers, and
 * never for accounts it names itself. The record is held by the reach (`holdRoleMine`), as
 * `record.get` is, and the operation itself asks that the holder is one of the people.
 */
export const PACK_ROLE_FIT = "staffing.fit";

/** The object `staffing.fit` is asked about, when it names a record and no accounts. */
export function fitObjectOf(input: unknown): string | null {
  const { accounts, together } = (input ?? {}) as {
    accounts?: unknown;
    together?: { object?: unknown } | null;
  };
  if (accounts !== undefined) return null;
  return typeof together?.object === "string" ? together.object : null;
}

/**
 * The record operations a pack role reaches on an object it makes or changes itself (`writes`,
 * ADR 1001), held there by `holdRoleWrites`: never a delete, a batch or an import.
 */
export const PACK_ROLE_WRITES: readonly string[] = [
  "record.create",
  "record.update",
  "record.publish",
  "record.restoreVersion",
  "record.versions",
  // One published version's values (the builder's changes since, stage 96): read as its list is.
  "record.version",
];

/**
 * The file operations a pack role reaches when a part of it declares `uploads` (ADR 0834, amended
 * 2026-12-23): a waiting upload of its own (never onto a note), which only a tool of its pack that
 * it may call attaches to a record. Nothing else of files: no serve, no delete, no read of bytes
 * for an agent, nothing of the storage cap. What it uploaded it cannot read back, but for its
 * holder's own certificates (stage 186, ADR 2460): `file.serve` answers those and nothing else to
 * an account with a pack role.
 */
export const PACK_ROLE_UPLOADS: readonly string[] = ["file.checkUpload", "file.upload"];
export const PACK_ROLE_OWN_FILE = "file.serve";

/**
 * The private files of the People its holder looks after (ADR 2320): reached by a pack role limited
 * to them on an object whose every record is private and that has a private file field (a body
 * scan's). An upload is for one of those People, and each file asked for is theirs
 * (`holdRoleLooksAfter`); who may open it is then `mayOpen`'s, as for everyone.
 */
export const PACK_ROLE_PRIVATE_FILES: readonly string[] = [
  "photo.checkUpload",
  "photo.upload",
  "photo.open",
  "photo.serve",
];

/**
 * The pictures of the People on the lists it ticks today (stage 173, ADR 2334): reached by a pack
 * role that reads anyone's basics, is limited to today on a list of People (a class's bookings) and
 * reads what that list is on. Whose is `mayOpen`'s to say: nobody who is not on one of today's.
 */
export const PACK_ROLE_FACES = "photo.profile.get";
/** The one way any file of a member's is sent, by an address given to the account itself. */
export const PACK_ROLE_PHOTO_SERVE = "photo.serve";

/** Whether the role is shown the faces on its lists of the day. */
function seesTodaysFaces(role: HeldPackRole): boolean {
  if (role.people !== "basics") return false;
  const lists = limitedLists(role.today);
  return lists.length > 0 && lists.every(({ list }) => role.read.includes(list.parent.name));
}

/** Whether the role reaches private files, by the objects its looks-after limit names. */
function opensPrivateFiles(role: HeldPackRole): boolean {
  return Object.keys(role.looksAfter?.reach ?? {}).some((name) => {
    const object = getObject(name);
    return (
      object?.customer?.private === true &&
      object.fields.some((f) => f.options?.members === "private")
    );
  });
}

/** The reads a pack role's `read` opens, on the objects it lists. Nothing else reads for it. */
export const PACK_ROLE_READS: readonly string[] = ["record.get", "record.list"];

/**
 * The core reads every pack role reaches whatever it lists (stage 47, ADR 0660): `screens.mine`,
 * which answers with the screens the account itself may open, and `places.mine` (stage 79, ADR
 * 1000), its menu of them, so a coach, a door or a team account signed in to the admin gets its
 * own screens and nothing else; and `settings.timezone`, the organisation's zone alone, its day.
 * None reads a record. Nothing else is opened to pack roles.
 */
export const PACK_ROLE_CORE_READS: readonly string[] = [
  "screens.mine",
  "places.mine",
  // What the account may do, for a screen to offer only that (ADR 1001).
  "access.mine",
  // The organisation's time zone alone, so a coach counts the gym's day (ADR 0402, 2026-12-22).
  "settings.timezone",
];

/**
 * What a pack's own tool may ask while it runs for a pack role: its pack's settings (ADR 2031),
 * and whether someone the coach looks after is an adult to keep a record for (ADR 2320). The
 * account itself reaches neither (`packRoleReaches`): called directly they are refused, as every
 * other operation is, whatever the input.
 */
export const PACK_ROLE_TOOL_READS: readonly string[] = [
  "extensionSettings.mine",
  "record.adultMayKeep",
];

/**
 * The operations every pack role reaches, about the account itself (stage 38, ADR 0702): its
 * own list of what to read, and confirming it read one. Each acts only for the calling person.
 */
export const PACK_ROLE_OWN: readonly string[] = ["ack.mine", "ack.confirm"];

/**
 * The account's own Today (stage 60, ADR 0874), which every pack role reaches: `today.get` and
 * `today.rows` answer with the items the account itself may see, and nothing else. What holds
 * (today/pack.ts, `roleReach`, and today/host.ts):
 *   - no host item: each is gated by a core operation no pack role reaches (`finance.report`,
 *     `approval.approve`, `staffing.uncovered`, `checklist.runs`, `notification.list`);
 *   - a pack item only when the role or a grant opens every tool of its gate, an every-staff tool
 *     (`anyStaff`) opening nothing;
 *   - an item the role itself opens reads only views of objects in the role's `read`;
 *   - whatever opened it, an item reading a view of an object the role reaches only for the
 *     People its holder looks after, or through the records naming it, is hidden; one reading an
 *     object the role reaches only on today is shown only when its SQL binds today's window, and
 *     never with its comparison;
 *   - its rows only over objects the role reads (else the count alone).
 * The views are judged by name: what an item's SQL does with them is the pack's code, reviewed
 * with it (its rows return only the columns they declare, ADR 0870).
 */
export const PACK_ROLE_TODAY: readonly string[] = ["today.get", "today.rows"];

/**
 * The reads every pack role reaches of an object that declares `staffRead` (stage 38, ADR 0701):
 * its current published versions, never a working copy. Each names its object in the input, and
 * the role is allowed it only when that object declares staff read (`packRoleAllows`): a search
 * of a public object, a blog post, is not opened by it.
 */
export const PACK_ROLE_STAFF_READS: readonly string[] = [
  "content.staffGet",
  "content.staffList",
  "content.search",
];

/** Whether `input` names an object every staff account reads the published version of. */
function namesStaffRead(input: unknown): boolean {
  const object = (input as { object?: unknown } | null)?.object;
  return typeof object === "string" && getObject(object)?.publishable?.staffRead === true;
}

/** `<extension>.<role>`. */
export const PACK_ROLE_NAME_RE = /^([a-z][a-z0-9]{1,29})\.([a-z][a-zA-Z0-9]{0,39})$/;

type ManifestRow = { manifest: string | null; status: string | null; source: string | null };

/** The installed manifest, if its extension may declare roles (active and shipped). */
function manifestOf(row: ManifestRow | undefined): Partial<ExtensionManifest> | null {
  if (!row?.manifest || row.status !== "active" || row.source !== "shipped") return null;
  return inProductWords(jsonColumn(row.manifest)) as Partial<ExtensionManifest>;
}

/** The objects of the manifest that say who looks after whom (`team`, ADR 0831). */
function teamsOf(extension: string, manifest: Partial<ExtensionManifest> | null): LooksAfterTeam[] {
  return Object.entries(manifest?.objects ?? {}).flatMap(([local, object]) => {
    if (!object.team) return [];
    const live =
      object.team.live && object.states
        ? { field: object.states.field, states: Object.freeze([...object.team.live]) }
        : undefined;
    // `live` names states the object no longer has: it counts nothing (fail closed).
    if (object.team.live && !live) return [];
    return [
      Object.freeze({
        object: `${extension}.${local}`,
        person: object.team.person,
        staff: Object.freeze([...object.team.staff]),
        ...(live ? { live: Object.freeze(live) } : {}),
      }),
    ];
  });
}

/**
 * The role's "mine" reach (ADR 0755) as the host holds it: each `through` object's states field
 * read from the manifest. A reach whose `live` names states its object no longer has reaches
 * nothing (fail closed: its path is left unwalkable).
 */
function mineOf(
  extension: string,
  role: RoleManifest,
  manifest: Partial<ExtensionManifest> | null,
): Record<string, MineReach> {
  return Object.fromEntries(
    Object.entries(role.mine ?? {}).map(([object, spec]) => {
      const local = spec.through.startsWith(`${extension}.`)
        ? spec.through.slice(extension.length + 1)
        : "";
      const states = Object.hasOwn(manifest?.objects ?? {}, local)
        ? manifest?.objects?.[local]?.states
        : undefined;
      const unreadable = spec.live && !states;
      return [
        object,
        Object.freeze({
          through: unreadable ? "" : spec.through,
          who: spec.who,
          path: Object.freeze(spec.path ? spec.path.split(".") : []),
          ...(spec.live && states
            ? {
                live: Object.freeze({ field: states.field, states: Object.freeze([...spec.live]) }),
              }
            : {}),
          ...(spec.within ? { within: Object.freeze({ ...spec.within }) } : {}),
          // The tools that may move a reached record's time (ADR 1840).
          ...(spec.retime
            ? {
                retime: Object.freeze({
                  tools: Object.freeze([...spec.retime.tools]),
                  by: spec.retime.by,
                  at: spec.retime.at,
                  aheadDays: spec.retime.aheadDays,
                }),
              }
            : {}),
          ...(spec.contacts
            ? {
                contacts: Object.freeze({
                  ...(spec.contacts.fields
                    ? { fields: Object.freeze([...spec.contacts.fields]) }
                    : {}),
                  ...(spec.contacts.parties
                    ? { parties: Object.freeze([...spec.contacts.parties]) }
                    : {}),
                }),
              }
            : {}),
        }),
      ];
    }),
  );
}

/** The role's key: the part of a stored name after its pack (`staffmember` of `bookings.staffmember`). */
export function packRoleKey(name: string): string | null {
  return PACK_ROLE_NAME_RE.exec(name)?.[2] ?? null;
}

/**
 * Whether `name` is a spelling of the listed role an admin may give (ADR 0990): its key, and a
 * pack that declares it (`programs.staffmember` for the coach listed as `bookings.staffmember`; never
 * `nopack.coach`).
 */
export function spells(
  role: { readonly name: string; readonly packs: readonly string[] },
  name: string,
): boolean {
  const pack = PACK_ROLE_NAME_RE.exec(name)?.[1];
  return samePackRole(role.name, name) && pack !== undefined && role.packs.includes(pack);
}

/** Whether two stored names name the same role (ADR 0990): the same key, whichever pack. */
export function samePackRole(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  const key = packRoleKey(a);
  return key !== null && key === packRoleKey(b);
}

/** One installed pack's declaration of a role, as `held` adds it up. */
interface Declared {
  readonly extension: string;
  readonly role: RoleManifest;
  readonly manifest: Partial<ExtensionManifest> | null;
}

/** One pack's part of a role: its limits, read from its manifest. */
function partOf({ extension, role, manifest }: Declared): PackRolePart {
  return Object.freeze({
    extension,
    ...(role.today ? { today: Object.freeze({ ...role.today }) } : {}),
    ...(role.looksAfter
      ? {
          looksAfter: Object.freeze({
            teams: Object.freeze(teamsOf(extension, manifest)),
            reach: Object.freeze({ ...role.looksAfter }),
          }),
        }
      : {}),
    ...(role.mine ? { mine: Object.freeze(mineOf(extension, role, manifest)) } : {}),
  });
}

/** Several parts' limits as one: each names its own pack's objects, so they never overlap. */
function mergedLimits(parts: readonly PackRolePart[]): Omit<PackRolePart, "extension"> {
  const today = parts.flatMap((p) => (p.today ? [p.today] : []));
  const looksAfter = parts.flatMap((p) => (p.looksAfter ? [p.looksAfter] : []));
  const mine = parts.flatMap((p) => (p.mine ? [p.mine] : []));
  return {
    ...(today.length ? { today: Object.freeze(Object.assign({}, ...today)) } : {}),
    ...(looksAfter.length
      ? {
          looksAfter: Object.freeze({
            teams: Object.freeze(looksAfter.flatMap((l) => l.teams)),
            reach: Object.freeze(Object.assign({}, ...looksAfter.map((l) => l.reach))),
          }),
        }
      : {}),
    ...(mine.length ? { mine: Object.freeze(Object.assign({}, ...mine)) } : {}),
  };
}

/**
 * The role `name` as the installed packs declaring its key give it (ADR 0990): their permissions
 * and reads added up, each pack's limits as its part. `declared` is in pack id order. With none,
 * it holds nothing (fail closed: a role no installed pack declares).
 */
function held(name: string, declared: readonly Declared[]): HeldPackRole {
  const extension = PACK_ROLE_NAME_RE.exec(name)?.[1] ?? "";
  const key = packRoleKey(name) ?? "";
  const parts = declared.map(partOf);
  const union = (pick: (role: RoleManifest) => readonly string[] | undefined) =>
    Object.freeze([...new Set(declared.flatMap((d) => pick(d.role) ?? []))]);
  return Object.freeze({
    name,
    extension,
    key,
    parts: Object.freeze(parts),
    label: declared[0]?.role.label ?? name,
    permissions: union((r) => r.permissions),
    read: union((r) => r.read),
    ...(declared.some((d) => d.role.people === "basics") ? { people: "basics" as const } : {}),
    ...(declared.some((d) => d.role.uploads === true) ? { uploads: true as const } : {}),
    // Each part's writes name its own pack's objects, so they never overlap (ADR 1001).
    ...(declared.some((d) => d.role.writes)
      ? {
          writes: Object.freeze(
            Object.assign({}, ...declared.map((d) => d.role.writes ?? {})) as Record<
              string,
              import("./pack-role-writes.ts").WriteReach
            >,
          ),
        }
      : {}),
    ...mergedLimits(parts),
  });
}

/** The installed packs' declarations of the role `key`, in pack id order. */
function declaredOf(
  rows: readonly { id: string; manifest: Partial<ExtensionManifest> | null }[],
  key: string,
): Declared[] {
  return rows
    .flatMap(({ id, manifest }) => {
      const roles = manifest?.roles ?? {};
      const role = Object.hasOwn(roles, key) ? roles[key] : undefined;
      return role ? [{ extension: id, role, manifest }] : [];
    })
    .sort((a, b) => (a.extension < b.extension ? -1 : a.extension > b.extension ? 1 : 0));
}

/**
 * The pack role the account `userId` holds, or null. One statement: the account's column and
 * the manifests of the packs declaring its key.
 */
export async function loadPackRole(
  db: Kysely<CoreDatabase>,
  userId: string,
): Promise<HeldPackRole | null> {
  return (await loadStaffRights(db, userId)).packRole;
}

/** What an account holds beyond its role: its pack role, and the permissions granted to it. */
export interface StaffRights {
  readonly packRole: HeldPackRole | null;
  /** Permissions a human admin granted the account one by one (ADR 0449). */
  readonly grants: readonly string[];
}

/**
 * The account's pack role (ADR 0436) and its granted permissions (ADR 0449), in one statement:
 * the account's row and the manifests of the installed packs declaring its role's key. The grants are columns of the same row, so reading
 * them costs nothing beyond the pack role's read.
 */
export async function loadStaffRights(
  db: Kysely<CoreDatabase>,
  userId: string,
): Promise<StaffRights> {
  const key = sql`substr(u.pack_role, strpos(u.pack_role, '.') + 1)`;
  const result = await sql<{
    pack_role: string | null;
    granted_permissions: unknown;
    declared: unknown;
  }>`
    SELECT u.pack_role, u.granted_permissions,
      CASE WHEN u.pack_role IS NULL THEN NULL ELSE (${declaringParts(key)}) END AS declared
    FROM core_user u
    WHERE u.id = ${userId}
  `.execute(db);
  const row = result.rows[0];
  const grants = parseGrants(row?.granted_permissions ?? null);
  if (!row?.pack_role) return { packRole: null, grants };
  const roleKey = packRoleKey(row.pack_role);
  if (roleKey === null) return { packRole: held(row.pack_role, []), grants };
  return {
    packRole: held(row.pack_role, declaredOf(partsFrom(row.declared, roleKey), roleKey)),
    grants,
  };
}

/**
 * The installed packs declaring the role `key` (an SQL expression), as one JSON array, read in
 * the statement that reads the account (ADR 0990), and only for an account holding a role (the
 * caller's CASE: nobody else's call reads core_extensions). Of each, only what the role is held
 * by: its declaration of the key, and of its objects only those saying who looks after whom
 * (`team`) or having states (their states field), which its limits read (review of #571: not
 * the whole manifest, a hundred kilobytes and more each). A manifest that does not name the key
 * is passed over by a plain substring test before any JSON is read. The key is letters and
 * digits (PACK_ROLE_NAME_RE), so it is a plain step of the JSON path. On Postgres the manifest is
 * `json` (kept as written, in the pack's key order), read with the json functions, and the answer
 * is `jsonb` (read it with `jsonColumn`).
 */
export function declaringParts(key: RawBuilder<unknown>): RawBuilder<unknown> {
  // A bound key has no type of its own on Postgres, where `jsonb -> unknown` is ambiguous.
  const name = sql`CAST((${key}) AS text)`;
  return sql`
    SELECT jsonb_agg(jsonb_build_object(
      'id', e.id,
      'role', e.manifest -> 'roles' -> ${name},
      'objects', coalesce((
        SELECT jsonb_object_agg(o.key, jsonb_build_object(
          'team', o.value -> 'team',
          'states', CASE WHEN json_typeof(o.value -> 'states') = 'object'
            THEN jsonb_build_object('field', o.value -> 'states' -> 'field') END
        ))
        FROM json_each(CASE WHEN json_typeof(e.manifest -> 'objects') = 'object'
          THEN e.manifest -> 'objects' ELSE '{}'::json END) o
        WHERE json_typeof(o.value -> 'team') = 'object' OR json_typeof(o.value -> 'states') = 'object'
      ), '{}'::jsonb)
    ) ORDER BY e.id)
    FROM core_extensions e
    WHERE e.status = 'active' AND e.source = 'shipped'
      AND strpos(e.manifest::text, '"' || ${name} || '"') > 0
      AND json_typeof(e.manifest -> 'roles' -> ${name}) = 'object'
  `;
}

/** `declaringParts`' answer as the rows `declaredOf` reads. */
function partsFrom(
  declared: unknown,
  key: string,
): { id: string; manifest: Partial<ExtensionManifest> }[] {
  const rows = (inProductWords(jsonColumn(declared)) ?? []) as {
    id: string;
    role: RoleManifest | null;
    objects: Record<string, unknown> | null;
  }[];
  return rows.flatMap((r) =>
    r.role
      ? [
          {
            id: r.id,
            manifest: {
              roles: { [key]: r.role },
              objects: (r.objects ?? {}) as ExtensionManifest["objects"],
            } as Partial<ExtensionManifest>,
          },
        ]
      : [],
  );
}

/** Every active shipped pack's objects that say who looks after whom (`team`, ADR 0831). */
export async function loadTeams(db: Kysely<CoreDatabase>): Promise<LooksAfterTeam[]> {
  const { rows } = await sql<{ id: string; objects: unknown }>`
    SELECT e.id, jsonb_object_agg(o.key, jsonb_build_object('team', o.value -> 'team',
      'states', CASE WHEN json_typeof(o.value -> 'states') = 'object'
        THEN jsonb_build_object('field', o.value -> 'states' -> 'field') END)) AS objects
    FROM core_extensions e, json_each(e.manifest -> 'objects') o
    WHERE e.status = 'active' AND e.source = 'shipped' AND strpos(e.manifest::text, '"team"') > 0
      AND json_typeof(e.manifest -> 'objects') = 'object' AND json_typeof(o.value -> 'team') = 'object'
    GROUP BY e.id ORDER BY e.id
  `.execute(db);
  return rows.flatMap((row) =>
    teamsOf(row.id, { objects: jsonColumn(row.objects) } as Partial<ExtensionManifest>),
  );
}

/**
 * The stored grants: a JSON list of permission names (Postgres's `jsonb`); anything
 * else is none (fail closed).
 */
export function parseGrants(stored: unknown): string[] {
  if (stored === null || stored === undefined || stored === "") return [];
  try {
    const value = jsonColumn(stored);
    return Array.isArray(value) ? value.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Every pack role an admin can give now, once per key (ADR 0990): those of installed, active,
 * shipped packs, each named by the first pack (by id) declaring its key, with every declaring
 * pack (`packs`) and its parts' descriptions together.
 */
export async function availablePackRoles(
  db: CrmDb["query"],
): Promise<(HeldPackRole & { description: string; packs: readonly string[] })[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", "manifest", "status", "source"])
    .where("status", "=", "active")
    .where("source", "=", "shipped")
    .orderBy("id")
    .execute();
  const installed = rows.map((row) => ({ id: row.id, manifest: manifestOf(row) }));
  const keys = [...new Set(installed.flatMap((r) => Object.keys(r.manifest?.roles ?? {})))];
  return keys
    .map((key) => {
      const declared = declaredOf(installed, key);
      const first = declared[0] as Declared;
      return {
        ...held(`${first.extension}.${key}`, declared),
        description: declared.map((d) => d.role.description).join(" "),
        packs: Object.freeze(declared.map((d) => d.extension)),
      };
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * Where packs present one label for two different roles (ADR 0990), a problem each: an admin
 * could not tell them apart (UI rule U13). Roles with the same key are one role, so they must
 * share their label. `packs` is each pack's id and its declared roles.
 */
export function packRoleLabelClashes(packs: readonly RolePack[]): string[] {
  return [
    ...new Set(
      rolePartProblems(packs)
        .filter((p) => p.path.endsWith(".label"))
        .map((p) => p.message),
    ),
  ];
}

/** A pack as the role checks read it: its id, its roles and the objects its tools may reach. */
export interface RolePack {
  readonly id: string;
  readonly roles?: Readonly<
    Record<
      string,
      {
        readonly label: string;
        readonly today?: Readonly<Record<string, unknown>>;
        readonly looksAfter?: Readonly<Record<string, unknown>>;
        readonly mine?: Readonly<Record<string, unknown>>;
      }
    >
  >;
  readonly permissions?: { readonly read?: readonly string[]; readonly write?: readonly string[] };
}

/** One problem with the roles of `pack`, where (`path`) and what. */
export interface RolePartProblem {
  readonly pack: string;
  readonly path: string;
  readonly message: string;
}

/**
 * What is wrong with the packs' roles taken together (ADR 0990, review of #571), each problem
 * named against every pack it involves:
 *   - one label for two different roles, or one role under two labels (U13);
 *   - a pack declaring a part of a role whose tools may reach (its `permissions.read` or
 *     `write`) an object another pack's part of the same role limits (to today, to the People
 *     its holder looks after, to the records naming them). A call of a pack's tool carries that
 *     pack's part's limits alone, so such a tool would read or change the other part's records
 *     without its limit: the role is refused instead. A today limit on changes alone
 *     (`only: "changes"`) is passed only by a write: reading stays open to the role anyway.
 * `cos ext check`, install and upgrade run it over the pack with the packs beside it; a core test
 * runs it over the release.
 */
export function rolePartProblems(packs: readonly RolePack[]): RolePartProblem[] {
  const problems: RolePartProblem[] = [];
  const declaring = (key: string) => packs.filter((p) => Object.hasOwn(p.roles ?? {}, key));
  const keys = new Set(packs.flatMap((p) => Object.keys(p.roles ?? {})));
  // As a person reads it: "{Term:staffmember}" and a pack's own "Coach" are one label in a gym.
  const labelOf = (pack: RolePack, key: string) =>
    inProductWords(pack.roles?.[key]?.label ?? "").trim();
  for (const key of keys) {
    const parts = declaring(key);
    const labels = [...new Set(parts.map((p) => labelOf(p, key)))];
    if (labels.length > 1) {
      const message = `The role ${key} is one role across ${parts.map((p) => p.id).join(", ")}, but they label it ${labels.map((l) => `"${l}"`).join(" and ")}: give it one label (UI rule U13).`;
      for (const p of parts) problems.push({ pack: p.id, path: `roles.${key}.label`, message });
    }
    for (const other of keys) {
      if (other <= key) continue;
      const theirs = declaring(other);
      const shared = labels.filter((l) =>
        theirs.some((p) => labelOf(p, other).toLowerCase() === l.toLowerCase()),
      );
      if (!shared.length) continue;
      const message = `"${shared[0]}" names two different roles, ${key} (${parts.map((p) => p.id).join(", ")}) and ${other} (${theirs.map((p) => p.id).join(", ")}): give one of them another label, or both the same key if they are one role (UI rule U13).`;
      for (const [k, ps] of [
        [key, parts],
        [other, theirs],
      ] as const) {
        for (const p of ps) problems.push({ pack: p.id, path: `roles.${k}.label`, message });
      }
    }
  }
  for (const key of keys) {
    const parts = declaring(key);
    for (const limited of parts) {
      const role = limited.roles?.[key];
      // A today limit on changes alone (`only: "changes"`) leaves reading open to the role, so
      // only another part's writes would pass it (issue #909).
      const changesOnly = (limit: unknown) =>
        (limit as { only?: unknown } | null)?.only === "changes";
      const today = Object.entries(role?.today ?? {});
      const limitsReads = new Set([
        ...today.filter(([, limit]) => !changesOnly(limit)).map(([object]) => object),
        ...Object.keys(role?.looksAfter ?? {}),
        ...Object.keys(role?.mine ?? {}),
      ]);
      const limitsWrites = new Set([...limitsReads, ...today.map(([object]) => object)]);
      for (const other of parts) {
        if (other.id === limited.id) continue;
        const reached = [
          ...(other.permissions?.read ?? []).filter((o) => limitsReads.has(o)),
          ...(other.permissions?.write ?? []).filter((o) => limitsWrites.has(o)),
        ];
        for (const object of new Set(reached)) {
          const message = `${other.id}'s tools may reach ${object}, which ${limited.id}'s part of the ${key} role limits: a call of ${other.id}'s tool carries ${other.id}'s part's limits alone, so a holder would reach ${object} past ${limited.id}'s limit. Give ${other.id}'s role another key, or take ${object} out of ${other.id}'s permissions.`;
          problems.push({ pack: other.id, path: `roles.${key}`, message });
          problems.push({ pack: limited.id, path: `roles.${key}`, message });
        }
      }
    }
  }
  return problems;
}

/** Whether the role's holder has private chats with the People they look after. */
export const chatsAsStaff = (role: HeldPackRole): boolean => readsItsPeoplesTexts(role);

/** Whether the role reads the texts of the People its holder looks after (`PACK_ROLE_TEXTS`). */
function readsItsPeoplesTexts(role: HeldPackRole): boolean {
  return role.people === "basics" && role.looksAfter !== undefined;
}

/**
 * Whether the role could allow `op` for some input: a tool whose permission it holds, or one of
 * the reads its objects open. Checked before the input is parsed, so an account with a pack role
 * learns nothing about any other operation, not even whether its input was valid.
 */
export function packRoleReaches(role: HeldPackRole, op: AnyOperation): boolean {
  // A pack's tool open to every staff account (ADR 0652): its host operation decides who may do
  // what, by a rule of its own (a checklist's "who may do it").
  if (op.packAnyStaff === true) return true;
  if (op.packPermissions === undefined && PACK_ROLE_OWN.includes(op.name)) return true;
  if (op.packPermissions === undefined && PACK_ROLE_STAFF_READS.includes(op.name)) return true;
  if (op.packPermissions !== undefined) {
    return op.packPermissions.some((p) => role.permissions.includes(p));
  }
  if (PACK_ROLE_CORE_READS.includes(op.name)) return true;
  if (PACK_ROLE_TODAY.includes(op.name)) return true;
  if (PACK_ROLE_PEOPLE.includes(op.name)) return role.people === "basics";
  if (PACK_ROLE_UPLOADS.includes(op.name) || op.name === PACK_ROLE_OWN_FILE) {
    return role.uploads === true;
  }
  if (PACK_ROLE_TEXTS.includes(op.name)) return readsItsPeoplesTexts(role);
  if (PACK_ROLE_CHATS.includes(op.name)) return chatsAsStaff(role);
  if (op.name === PACK_ROLE_FACES) return seesTodaysFaces(role);
  if (op.name === PACK_ROLE_PHOTO_SERVE && seesTodaysFaces(role)) return true;
  if (PACK_ROLE_PRIVATE_FILES.includes(op.name)) return opensPrivateFiles(role);
  if (op.name === PACK_ROLE_CONTACTS) return Object.values(role.mine ?? {}).some((r) => r.contacts);
  if (op.name === PACK_ROLE_FIT) return Object.keys(role.mine ?? {}).length > 0;
  const writes = Object.keys(role.writes ?? {}).length > 0;
  if (writes && PACK_ROLE_WRITES.includes(op.name)) return true;
  return (role.read.length > 0 || writes) && PACK_ROLE_READS.includes(op.name);
}

/**
 * Whether a permission granted to the account opens the pack tool `op`: one of the tool's
 * permissions its installed pack still declares grantable (ADR 0449), or a core operation whose
 * permission is one of FIXED_ROLE_CORE_GRANTS (ADRs 0783 and 0649). So for an account holding a pack role a
 * grant opens exactly the tools naming the granted permission and those few core operations, and
 * no record read, list, search or setting (ADR 0600).
 */
export function grantOpens(grants: readonly string[], op: AnyOperation): boolean {
  // The few core permissions a fixed role's account may be granted (ADRs 0783 and 0649).
  if (FIXED_ROLE_CORE_GRANTS.includes(op.permission) && grants.includes(op.permission)) return true;
  return (op.packGrantable ?? []).some((p) => grants.includes(p));
}

/**
 * Whether what the account holds could allow `op` for some input (its pack role, or a grant of
 * one of the tool's grantable permissions). Checked before the input is parsed, as for the role.
 */
export function staffRightsReach(rights: StaffRights, op: AnyOperation): boolean {
  if (!rights.packRole) return true;
  return grantOpens(rights.grants, op) || packRoleReaches(rights.packRole, op);
}

/**
 * What allows a staff call (ADR 0600): `grant`, a permission granted one by one (judged first, so a
 * role's limit never blocks what a grant allows); `packRole`, the pack role the account holds (and
 * only then are its limits carried); `role`, the account's own role or a core grant (an account
 * without a pack role); null, nothing (refused).
 */
export type StaffAuthority = "grant" | "packRole" | "role";

/**
 * Which authority allows a staff account to call `op` with this parsed input, or null. The one
 * decision the pipeline makes for a staff call (`staffMayCall`), and the one that says whether
 * the pack role's limits travel with it (`roleLimitsFor`).
 *   - With a pack role: a grant of one of the tool's grantable pack permissions (never a core
 *     permission: those count for nothing beside a pack role), else the pack role itself.
 *   - Without one: the account's role, or a core permission granted to it (`role`), else a
 *     grant of the tool's grantable pack permission (`grant`).
 */
export function staffAuthority(
  user: { role: Role },
  rights: StaffRights,
  op: AnyOperation,
  input: unknown,
): StaffAuthority | null {
  if (rights.packRole) {
    if (grantOpens(rights.grants, op)) return "grant";
    // A role never holds a restricted permission (the contract refuses it); fail closed anyway.
    if (op.packRestricted) return null;
    return packRoleAllows(rights.packRole, op, input) ? "packRole" : null;
  }
  // A restricted tool (ADR 0625): an admin holds it; anyone else only by a grant of it. The
  // tool's own core permission (`records:write`, which every member holds) is not enough.
  if (op.packRestricted) {
    if (user.role === "admin") return "role";
    return grantOpens(rights.grants, op) ? "grant" : null;
  }
  if (holdsPermission(user, rights.grants, op.permission)) return "role";
  return grantOpens(rights.grants, op) ? "grant" : null;
}

/**
 * The pack role's limit to today a call of `op` holds (ADR 0553): the role's, unless a grant
 * opens the operation, in which case the grant, not the role, allows it and the role's limit
 * does not apply (ADR 0600). Input-independent (a grant opens a tool whatever its input), so the
 * pipeline decides it before the input is parsed.
 */
export function roleLimitsFor(
  rights: StaffRights,
  op: AnyOperation,
): import("./pack-role-today.ts").TodayLimits | undefined {
  const role = rights.packRole;
  if (!role) return undefined;
  // On a tool of one of the role's packs, that pack's part's limit (ADR 0990); else every part's.
  const today = (partOn(role, op) ?? role).today;
  if (!today) return undefined;
  return grantOpens(rights.grants, op) ? undefined : today;
}

/**
 * The part of `role` whose pack's tool `op` is (ADR 0990), or null: a core operation, or another
 * pack's tool (an every-staff tool, ADR 0652). A role with no parts listed is its one pack's.
 */
function partOn(role: HeldPackRole, op: AnyOperation): PackRolePart | null {
  const pack = /^x\.([a-z][a-z0-9]*)\./.exec(op.name)?.[1];
  if (!pack) return null;
  const parts = role.parts ?? [role];
  return parts.find((p) => p.extension === pack) ?? null;
}

/**
 * The pack role's limit to the People its holder looks after a call of `op` holds (ADR 0889): as
 * for today's (`roleLimitsFor`), the role's unless a grant opens the operation. `userId` is the
 * account itself, whose People they are.
 */
export function roleLooksAfterFor(
  rights: StaffRights,
  op: AnyOperation,
  userId: string,
): LooksAfterLimit | undefined {
  const role = rights.packRole;
  if (!role) return undefined;
  // Another pack's tool the role reaches (`anyStaff`, ADR 0652: Daily checklists') answers for
  // the account by its own host operations: the limit is about the role's own packs' records,
  // and holding it there would refuse those operations (it fails closed). On a tool of one of
  // the role's packs, that pack's part's limit alone (ADR 0990): Bookings' class list is not
  // held to the clients Programs' part looks after.
  const part = partOn(role, op);
  if (op.name.startsWith("x.") && !part) return undefined;
  const looksAfter = (part ?? role).looksAfter;
  if (!looksAfter) return undefined;
  return grantOpens(rights.grants, op) ? undefined : { userId, ...looksAfter };
}

/**
 * The pack role's "mine" reach a call of `op` holds (ADR 0755): as for the People its holder
 * looks after (`roleLooksAfterFor`), the role's unless a grant opens the operation, and not on
 * another pack's tool. `userId` is the account the records must name.
 */
export function roleMineFor(
  rights: StaffRights,
  op: AnyOperation,
  userId: string,
): MineLimit | undefined {
  const role = rights.packRole;
  if (!role) return undefined;
  const part = partOn(role, op);
  if (op.name.startsWith("x.") && !part) return undefined;
  const mine = (part ?? role).mine;
  if (!mine) return undefined;
  return grantOpens(rights.grants, op) ? undefined : Object.freeze({ userId, reach: mine });
}

/**
 * The pack role's writes a call of `op` holds (ADR 1001): as for the People its holder looks
 * after (`roleLooksAfterFor`), the role's unless a grant opens the operation, and not on another
 * pack's tool. With them, what the role reads whole and whom it looks after (a `through` change).
 */
export function roleWritesFor(
  rights: StaffRights,
  op: AnyOperation,
  userId: string,
): import("./pack-role-writes.ts").WritesLimit | undefined {
  const role = rights.packRole;
  if (!role?.writes) return undefined;
  const part = partOn(role, op);
  if (op.name.startsWith("x.") && !part) return undefined;
  if (grantOpens(rights.grants, op)) return undefined;
  return Object.freeze({
    userId,
    writes: role.writes,
    read: role.read,
    ...(role.looksAfter ? { looksAfter: role.looksAfter } : {}),
  });
}

/**
 * Whether a person with these rights could call `op` (with `input`), by the pipeline's own
 * checks for a person's call: the operation's audience, its actors and `staffAuthority`.
 */
export function personMayCall(
  op: AnyOperation,
  user: { id: string; role: Role },
  rights: StaffRights,
  input: unknown = {},
): boolean {
  if (!allowsAudience(op, staffPrincipal(user))) return false;
  if (op.actors && !op.actors.includes("human")) return false;
  return staffAuthority(user, rights, op, input) !== null;
}

/**
 * Whether a staff account may call `op` (with this parsed input), by what it holds
 * (`staffAuthority`): a pack role and the pack permissions granted to it (ADRs 0436, 0600); or
 * its role, or a permission granted to it that is still grantable (ADR 0449): a core one by
 * `op.permission`, a pack's by the tool's own permission when its pack declares it grantable.
 * The pipeline asks this on every staff call. Actors, MCP scopes and the gate are judged beside
 * it, so a grant never lets an AI actor make a call that is for a person.
 */
export function staffMayCall(
  user: { role: Role },
  rights: StaffRights,
  op: AnyOperation,
  input: unknown,
): boolean {
  return staffAuthority(user, rights, op, input) !== null;
}

/** Whether the role allows `op` with this (parsed) input. */
export function packRoleAllows(role: HeldPackRole, op: AnyOperation, input: unknown): boolean {
  if (!packRoleReaches(role, op)) return false;
  if (
    op.packPermissions !== undefined ||
    op.packAnyStaff === true ||
    PACK_ROLE_OWN.includes(op.name)
  )
    return true;
  // The account's own screens and menu (ADRs 0660, 1000): input empty, answer the account's.
  if (PACK_ROLE_CORE_READS.includes(op.name)) return true;
  // The account's own Today (ADR 0874): its answer is gated item by item for the account.
  if (PACK_ROLE_TODAY.includes(op.name)) return true;
  // Anyone's basics, for a role a part of which declares it (stage 79).
  if (PACK_ROLE_PEOPLE.includes(op.name)) return role.people === "basics";
  // A waiting upload of its own, never one onto a note (ADR 0834): a note is not the role's.
  if (PACK_ROLE_UPLOADS.includes(op.name)) {
    return role.uploads === true && (input as { note?: unknown } | null)?.note === undefined;
  }
  // One file: the operation serves this account its own certificates and no other (ADR 2460).
  if (op.name === PACK_ROLE_OWN_FILE) return role.uploads === true;
  // The texts of the People its holder looks after (stage 98): the operation holds the limit.
  if (PACK_ROLE_TEXTS.includes(op.name)) return readsItsPeoplesTexts(role);
  if (PACK_ROLE_CHATS.includes(op.name)) return chatsAsStaff(role);
  // The faces on its lists of the day: the operation holds whose (stage 173).
  if (op.name === PACK_ROLE_FACES || op.name === PACK_ROLE_PHOTO_SERVE) return true;
  // Private files of those People, whose they are held by the limit (ADR 2320).
  if (PACK_ROLE_PRIVATE_FILES.includes(op.name)) return opensPrivateFiles(role);
  // The People a reached record names (record.contacts): only of an object whose reach declares
  // its contacts; the record itself is held by the reach (holdRoleMine), as record.get is.
  if (op.name === PACK_ROLE_CONTACTS) {
    const object = (input as { object?: unknown } | null)?.object;
    return typeof object === "string" && Boolean(role.mine?.[object]?.contacts);
  }
  // Whether a reached record's people can work at some times (staffing.fit): only by the record.
  if (op.name === PACK_ROLE_FIT) {
    const object = fitObjectOf(input);
    return object !== null && Boolean(role.mine?.[object]);
  }
  // A published version every staff account reads (ADR 0701): only of a staff-read object.
  if (PACK_ROLE_STAFF_READS.includes(op.name)) return namesStaffRead(input);
  // record.get and record.list name their object in the input.
  const object = (input as { object?: unknown } | null)?.object;
  if (typeof object !== "string") return false;
  // An object it makes or changes itself (ADR 1001): what `holdRoleWrites` then holds.
  const write = role.writes?.[object];
  if (write) {
    const changes = Boolean(write.change?.any || write.change?.made || write.change?.through);
    if (op.name === "record.create") return write.create === true;
    // A change, a publish or a restore: only a role that changes some of its records.
    if (["record.update", "record.publish", "record.restoreVersion"].includes(op.name)) {
      return changes;
    }
    // A read: of those it may change, or of every one when it reads the object whole.
    if (
      op.name === "record.versions" ||
      op.name === "record.version" ||
      PACK_ROLE_READS.includes(op.name)
    ) {
      return changes || role.read.includes(object);
    }
  }
  return PACK_ROLE_READS.includes(op.name) && role.read.includes(object);
}

// --- Device roles (stage 51, ADR 0781) -------------------------------------------------------------
//
// A pack declares device roles (`deviceRoles` in its manifest) as it declares staff roles, for a
// holder that is not a person: an enrolled device of use `role` (`core_device.role`, ADR 0780).
// While it holds one, the role is all the device may do: the pipeline lets its credential call
// the pack's tools open to `device` whose permission the role lists, and `device.heartbeat`, and
// refuses everything else before the input is looked at. No record read, no core operation.

/** A device role as an enrolled device holds it. */
export interface HeldDeviceRole {
  /** `<extension>.<role>`, as stored on the device. */
  readonly name: string;
  readonly extension: string;
  readonly label: string;
  /** Tool permissions (`<extension>:<word>`) the role holds. */
  readonly permissions: readonly string[];
  /** Its screen in the pack; none for the host's own role, whose screen is the desk's page. */
  readonly screen: { readonly block: string; readonly export: string } | null;
  /** The host's own operations it reaches beside the heartbeat. */
  readonly calls?: readonly string[];
}

/**
 * The check-in tablet (stage 169, ADR 2293): the one device role that is the host's own. It checks
 * people in, whatever packs are installed, so no pack declares it. No pack can take its name: an
 * extension's id is never `host`.
 */
export const CHECKIN_ROLE = "host.checkin";

const HOST_DEVICE_ROLE: HeldDeviceRole = Object.freeze({
  name: CHECKIN_ROLE,
  extension: "",
  label: "Check-in",
  permissions: Object.freeze([]),
  screen: null,
  calls: Object.freeze(["visit.arrive"]),
});

/** The core operations every device role reaches: its own heartbeat (last seen). */
export const DEVICE_ROLE_CORE: readonly string[] = ["device.heartbeat"];

/**
 * The device role `name` an installed, active, shipped pack declares now, or null. A role whose
 * pack is disabled, uninstalled or not shipped, or that the manifest no longer declares, holds
 * nothing (fail closed). One statement: the pack's row, by primary key.
 */
export async function loadDeviceRole(
  db: Kysely<CoreDatabase>,
  name: string,
): Promise<HeldDeviceRole | null> {
  if (name === CHECKIN_ROLE) return HOST_DEVICE_ROLE;
  const match = PACK_ROLE_NAME_RE.exec(name);
  if (!match) return null;
  const extension = match[1] as string;
  const local = match[2] as string;
  const row = await db
    .selectFrom("core_extensions")
    .select(["manifest", "status", "source"])
    .where("id", "=", extension)
    .executeTakeFirst();
  let manifest: Partial<ExtensionManifest> | null;
  try {
    manifest = manifestOf(row);
  } catch {
    return null;
  }
  const roles = manifest?.deviceRoles ?? {};
  const role: DeviceRoleManifest | undefined = Object.hasOwn(roles, local)
    ? roles[local]
    : undefined;
  if (!role) return null;
  return Object.freeze({
    name,
    extension,
    label: role.label,
    permissions: Object.freeze([...role.permissions]),
    screen: Object.freeze({ block: role.screen.block, export: role.screen.export }),
  });
}

/**
 * Whether a device holding `role` may call `op` (for any input): its own heartbeat, or a tool of
 * the role's own pack, open to `device` only, whose permission the role holds. Checked before the
 * input is parsed, so a device learns nothing about any other operation.
 */
export function deviceRoleReaches(role: HeldDeviceRole, op: AnyOperation): boolean {
  const audiences = audiencesOf(op);
  if (audiences.length !== 1 || audiences[0] !== "device") return false;
  if (op.packPermissions === undefined) {
    return DEVICE_ROLE_CORE.includes(op.name) || role.calls?.includes(op.name) === true;
  }
  if (!op.name.startsWith(`x.${role.extension}.`)) return false;
  return op.packPermissions.some((p) => role.permissions.includes(p));
}
