// Members' photos (stage 150, ADRs 2100 to 2102): a picture or a private file a member adds from
// their phone, and a picture staff add to what members read. A person only; no AI and no MCP client
// reaches any of these.
//
//   photo.checkUpload    customer, staff   may this upload go ahead: asked before its bytes
//   photo.upload         customer, staff   make the picture again, keep it, waiting for its record
//   photo.open           customer, staff   signed addresses of the files the caller may see now
//   photo.serve          customer, staff   may the caller be sent this one now (the route asks)
//   photo.delete         customer          delete one of your own
//   photo.takeDown       customer, staff   "I'm in this photo": hidden from everyone at once
//   photo.toCheck        staff             what was asked to be taken down, to look at
//   photo.putBack        staff             show one again
//   photo.remove         staff             delete one for good
//   photo.profile.get    customer, staff   profile pictures of people the caller may see
//   photo.profile.remove customer, staff   take one away
//   photo.settings.get   staff             whether children may share pictures
//   photo.settings.set   staff             change it: a human admin
//
// Who may be shown a file is one rule (photos/store.ts, `mayOpen`), asked again on every request.
// The bytes never pass through an operation's input: the route (http/photos.ts) reads them.
import {
  MEMBER_PDF_MAX_BYTES,
  MEMBER_PICTURE_MAX_BYTES,
  sniffMemberFile,
} from "@composable-os/sdk";
import { sql } from "kysely";
import { z } from "zod";
import { NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { HEALTH_LETTER } from "../health/people.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext, type RecordChange } from "../operation.ts";
import {
  PHOTO_LINK_TTL_MS,
  PHOTO_SIZES,
  PHOTOS_ROUTE,
  type PhotoSize,
  photoCaller,
} from "../photos/links.ts";
import { bareJpeg, isWholeHeic, type MadePicture, pictureMaker } from "../photos/maker.ts";
import {
  actsFor,
  assertMayShare,
  childrenMayShare,
  heldToRole,
  inPictureTurn,
  MEMBER_FILE_USES,
  MEMBER_FILES_MAX_BYTES,
  MEMBER_FILES_PER_DAY,
  MEMBER_FILES_PREFIX,
  MEMBER_PHOTOS_SETTING,
  type MemberFileRow,
  type MemberFileUse,
  mayDelete,
  mayOpen,
  memberFile,
  memberFileGuard,
} from "../photos/store.ts";
import { jsonList } from "../records/common.ts";
import {
  filesTotalSql,
  filesUsage,
  isWholePdf,
  prepareRecordFile,
  STAGED_FILES_PER_UPLOADER,
} from "../records/files.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDay } from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";
import { filesCapBytes, noticeNearlyFull, storageFull } from "./file.ts";
import { loadRecord } from "./record-shape.ts";

const photoId = z.string().startsWith("mfl_").max(64).describe("The photo or file (mfl_…)");
const personId = z.string().startsWith("per_").max(64);
const use = z
  .enum(MEMBER_FILE_USES)
  .describe(
    "`shared`: for a record others read (a post, a chat). `private`: for the person it belongs " +
      "to and the staff named, never shared. `profile`: the person's own picture, a square",
  );

/** The one answer for a file the caller may not have: the same, whatever the reason. */
const photoNotFound = () => new OperationError("not_found", "Not found", { object: "photo" });

const tooBig = (max: number, pdf: boolean) =>
  new ValidationError(
    pdf
      ? "That file is too big. Pick one under 10 MB."
      : "That picture is too big. Pick one under 15 MB.",
    { reason: "too_large", max, httpStatus: 413 },
  );

/** Core bookkeeping, not a record: the seam does not judge it, and no automation hears of it. */
function record(ctx: HandlerContext, change: RecordChange): void {
  (ctx.recordHostChange ?? ctx.recordChange)({ ...change, restricted: true });
}

const pictureOut = z.object({
  id: z.string(),
  type: z.enum(["image/jpeg", "application/pdf"]),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  url: z.string().describe("Its address on the host, for you alone and only until `until`"),
  smallUrl: z.string().nullable().describe("The small size's, at most 400 wide; null for a PDF"),
  until: z.string().describe("When the addresses stop working: ask again for new ones"),
});

/** A file's signed addresses, for the caller alone. The caller was found to be allowed it. */
async function signed(
  ctx: HandlerContext,
  row: MemberFileRow,
): Promise<z.infer<typeof pictureOut>> {
  const caller = photoCaller(ctx.principal);
  if (!ctx.photoLinks || !caller) {
    throw new OperationError("config", "Photos are not configured here");
  }
  const until = Date.parse(ctx.now) + PHOTO_LINK_TTL_MS;
  const address = async (size: PhotoSize) => {
    const signature = await ctx.photoLinks?.sign({ id: row.id, size, until }, caller);
    return `${PHOTOS_ROUTE}/${row.id}?size=${size}&until=${until}&signature=${signature}`;
  };
  return {
    id: row.id,
    type: row.type,
    width: row.width === null ? null : Number(row.width),
    height: row.height === null ? null : Number(row.height),
    url: await address("large"),
    smallUrl: row.small_key ? await address("small") : null,
    until: new Date(until).toISOString(),
  };
}

// --- Uploading -----------------------------------------------------------------------------------

interface Sending {
  /** Whose the file is: null for a picture staff share. */
  person: string | null;
  cap: number;
  used: number;
  /** The business's day the upload is counted in (a customer's only). */
  day: string;
}

/**
 * Everything an upload is held to except its bytes: whose it is, whether this account may share,
 * the day's number, the account's own space and the business's. Asked before the route reads the
 * body (with the size it was told) and again once the picture is made (with its stored size).
 */
async function assertMaySend(
  ctx: HandlerContext,
  input: { use: MemberFileUse; person?: string | undefined },
  size: number,
): Promise<Sending> {
  const caller = ctx.principal;
  let person: string | null = null;
  if (input.use === "shared" && input.person) {
    throw new ValidationError("A shared picture belongs to whoever sends it", { field: "person" });
  }
  if (caller.kind === "customer") {
    person = input.person ?? caller.personId;
    if (!(await actsFor(ctx, person))) throw new NotFoundError("person", person);
    if (input.use === "shared") await assertMayShare(ctx, person);
  } else if (input.use !== "shared") {
    const people = getObject("person");
    if (!input.person) {
      throw new ValidationError("Say whose this is", { field: "person", rule: "person_needed" });
    }
    if (!people || !(await loadRecord(ctx, people, input.person))) {
      throw new NotFoundError("person", input.person);
    }
    person = input.person;
  }
  const day = localDay(ctx.now, (await loadGeneralSettings(ctx.db)).timezone || "UTC").date;
  if (caller.kind === "customer") {
    const sent = await ctx.db
      .selectFrom("core_member_file_day")
      .select("files")
      .where("customer_id", "=", caller.customerId)
      .where("day", "=", day)
      .executeTakeFirst();
    if (Number(sent?.files ?? 0) >= MEMBER_FILES_PER_DAY) {
      throw new ValidationError(
        `You've added ${MEMBER_FILES_PER_DAY} photos today. You can add more tomorrow.`,
        { reason: "day_full", max: MEMBER_FILES_PER_DAY },
      );
    }
    const held = await ctx.db
      .selectFrom("core_member_file")
      .select(sql<number>`coalesce(sum(bytes + small_bytes), 0)`.as("bytes"))
      .where("customer_id", "=", caller.customerId)
      .executeTakeFirst();
    if (Number(held?.bytes ?? 0) + size > MEMBER_FILES_MAX_BYTES) {
      throw new ValidationError("Your photos are using all their space. Delete some to add more.", {
        reason: "person_full",
        max: MEMBER_FILES_MAX_BYTES,
      });
    }
  }
  const cap = await filesCapBytes(ctx.db);
  const used = (await filesUsage(ctx.db)).bytes;
  if (used + size > cap) {
    if (caller.kind === "staff") throw storageFull(cap);
    throw new ValidationError("Photos can't be added right now. Let the staff know.", {
      reason: "storage_full",
      httpStatus: 413,
    });
  }
  return { person, cap, used, day };
}

/** The guards the batch holds at commit, whatever another upload did meanwhile. */
function sendingGuards(ctx: HandlerContext, sending: Sending, size: number) {
  const { db } = ctx;
  const caller = ctx.principal;
  const cap = memberFileGuard(db, "cap", sql`${filesTotalSql()} + ${size} <= ${sending.cap}`);
  if (caller.kind !== "customer") {
    return [
      memberFileGuard(
        db,
        "waiting",
        sql`(SELECT count(*) < ${STAGED_FILES_PER_UPLOADER} FROM core_member_file WHERE attached_at IS NULL AND user_id = ${ctx.user.id})`,
      ),
      cap,
    ];
  }
  const me = caller.customerId;
  return [
    sql`INSERT INTO core_member_file_day AS d (customer_id, day, files) VALUES (${me}, ${sending.day}, 1)
      ON CONFLICT (customer_id) DO UPDATE SET day = excluded.day,
        files = CASE WHEN d.day = excluded.day THEN d.files + 1 ELSE 1 END`.compile(db),
    memberFileGuard(
      db,
      "day",
      sql`(SELECT files <= ${MEMBER_FILES_PER_DAY} FROM core_member_file_day WHERE customer_id = ${me})`,
    ),
    memberFileGuard(
      db,
      "person",
      sql`(SELECT coalesce(sum(bytes + small_bytes), 0) + ${size} <= ${MEMBER_FILES_MAX_BYTES} FROM core_member_file WHERE customer_id = ${me})`,
    ),
    cap,
  ];
}

export const photoCheckUpload = defineOperation({
  name: "photo.checkUpload",
  description:
    "Whether a photo or private file of this size may be added now: whose it is, whether you may " +
    "share pictures, 30 a day and 500 MB for each customer, and the business's storage. The upload " +
    "route asks it before reading the file. Read-only.",
  input: z.object({
    use,
    person: personId
      .optional()
      .describe("Whose it is, when it is not yours: a child linked to you"),
    bytes: z.number().int().min(0).describe("The size the upload says it is"),
  }),
  output: z.object({ ok: z.literal(true) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (input.bytes > MEMBER_PICTURE_MAX_BYTES) throw tooBig(MEMBER_PICTURE_MAX_BYTES, false);
    await assertMaySend(ctx, input, input.bytes);
    return { ok: true as const };
  },
});

/** What is stored for an upload: one or two objects, made or checked here. */
type Prepared =
  | { type: "image/jpeg"; large: MadePicture; small: MadePicture }
  | { type: "application/pdf"; bytes: Uint8Array };

const damaged = () =>
  new ValidationError("That picture can't be read. Pick another one.", { reason: "type" });

/** Reads the bytes for what they are and makes them safe to keep, or refuses them. */
async function prepare(
  ctx: HandlerContext,
  bytes: Uint8Array,
  as: MemberFileUse,
  day: string,
): Promise<Prepared> {
  const type = sniffMemberFile(bytes);
  if (type === "application/pdf") {
    if (as !== "private") throw damaged();
    if (bytes.byteLength > MEMBER_PDF_MAX_BYTES) throw tooBig(MEMBER_PDF_MAX_BYTES, true);
    if (!isWholePdf(bytes)) {
      throw new ValidationError("That file can't be read. Pick another one.", { reason: "type" });
    }
    return { type, bytes };
  }
  if (!type) throw damaged();
  // Read as the type it starts as, to its end: one cut off, or with something else inside, goes no
  // further. What is decoded has already lost its place, its camera and its words.
  const whole =
    type === "image/heic" ? isWholeHeic(bytes) && bytes : prepareRecordFile(bytes, type)?.bytes;
  if (!whole) throw damaged();
  const maker = pictureMaker();
  if (!maker) throw new OperationError("config", "Photos are not configured here");
  const made = await inPictureTurn(ctx, day, () =>
    maker.make(whole, type, { square: as === "profile" }).catch(() => {
      throw new OperationError("timeout", "Your photo wasn't added. Try again in a moment.", {
        reason: "busy",
        httpStatus: 503,
      });
    }),
  );
  if (!made.ok) {
    if (made.reason === "damaged") throw damaged();
    throw new ValidationError("That picture is too large. Pick a smaller one.", {
      reason: "too_many_pixels",
    });
  }
  const large = bareJpeg(made.large);
  const small = bareJpeg(made.small);
  if (!large || !small) throw damaged();
  return { type: "image/jpeg", large, small };
}

export const photoUpload = defineOperation({
  name: "photo.upload",
  description:
    "Add a photo from a phone (JPEG, PNG, WebP or HEIC, at most 15 MB) or, for a private file, a " +
    "PDF (at most 10 MB). A photo is made again in two sizes from its pixels, so the place, the " +
    "camera and everything else in it are gone before it is kept. A shared or private one waits " +
    "for the record whose file field is then set to its id, and is deleted if nothing takes it " +
    "within a day; a profile picture takes the place of the last one at once. The file comes from " +
    "the upload route (POST /api/v1/photos), not from this input. A person only.",
  input: z.object({
    use,
    person: personId
      .optional()
      .describe("Whose it is, when it is not yours: a child linked to you"),
  }),
  output: z.object({
    id: z.string(),
    use: z.enum(MEMBER_FILE_USES),
    type: z.enum(["image/jpeg", "application/pdf"]),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const bytes = ctx.upload?.bytes;
    if (!bytes?.byteLength) {
      throw new ValidationError("Send the file itself to /api/v1/photos: this takes no file", {
        reason: "no_file",
      });
    }
    if (bytes.byteLength > MEMBER_PICTURE_MAX_BYTES) throw tooBig(MEMBER_PICTURE_MAX_BYTES, false);
    // Before the work of making it: a refused account costs the host no decoding.
    const { day } = await assertMaySend(ctx, input, 0);
    const prepared = await prepare(ctx, bytes, input.use, day);
    const picture = prepared.type === "image/jpeg" ? prepared : null;
    const main = prepared.type === "image/jpeg" ? prepared.large.bytes : prepared.bytes;
    const size = main.byteLength + (picture?.small.bytes.byteLength ?? 0);
    const sending = await assertMaySend(ctx, input, size);
    if (!ctx.media) throw new OperationError("config", "File storage is not configured here");
    const store = ctx.media;
    const id = newId("memberFile");
    const key = `${MEMBER_FILES_PREFIX}${id}`;
    const small = picture && { key: `${key}-small`, bytes: picture.small.bytes };
    const caller = ctx.principal;
    if (input.use === "profile") {
      ctx.write(
        ctx.db
          .deleteFrom("core_member_file")
          .where("use", "=", "profile")
          .where("person_id", "=", sending.person),
      );
    }
    ctx.write(
      ...sendingGuards(ctx, sending, size),
      ctx.db.insertInto("core_member_file").values({
        id,
        use: input.use,
        person_id: sending.person,
        customer_id: caller.kind === "customer" ? caller.customerId : null,
        user_id: caller.kind === "customer" ? null : ctx.user.id,
        type: prepared.type,
        key,
        bytes: main.byteLength,
        width: picture?.large.width ?? null,
        height: picture?.large.height ?? null,
        small_key: small?.key ?? null,
        small_bytes: small?.bytes.byteLength ?? 0,
        created_at: ctx.now,
        attached_at: input.use === "profile" ? ctx.now : null,
      }),
    );
    record(ctx, {
      object: "memberFile",
      id,
      action: "create",
      after: { use: input.use, person: sending.person, type: prepared.type, bytes: size },
    });
    await noticeNearlyFull(ctx, sending.used + size, sending.cap);
    return ctx.afterCommit(async () => {
      // Stored once its row commits: a failed batch leaves nothing in the bucket. A failed store
      // leaves no row: its delete queues whatever of the two sizes arrived.
      if (!ctx.simulation) {
        try {
          await store.put(key, main, prepared.type);
          if (small) await store.put(small.key, small.bytes, "image/jpeg");
        } catch {
          await ctx.db
            .deleteFrom("core_member_file")
            .where("id", "=", id)
            .execute()
            .catch(() => {});
          throw new OperationError("timeout", "Your photo wasn't added. Try again in a moment.", {
            reason: "not_stored",
            httpStatus: 503,
          });
        }
      }
      return {
        id,
        use: input.use,
        type: prepared.type,
        width: picture?.large.width ?? null,
        height: picture?.large.height ?? null,
      };
    });
  },
});

// --- Opening -------------------------------------------------------------------------------------

export const photoOpen = defineOperation({
  name: "photo.open",
  description:
    "The addresses of photos and private files you may see now (at most 50): for you alone, and " +
    "only for a few minutes. One you may not see, one taken down and one that does not exist are " +
    "left out, all the same. Read-only.",
  input: z.object({ ids: z.array(photoId).min(1).max(50) }),
  output: z.object({ items: z.array(pictureOut) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const items: z.infer<typeof pictureOut>[] = [];
    for (const id of new Set(input.ids)) {
      const row = await memberFile(ctx.db, id);
      if (!row) continue;
      if (await mayOpen(ctx, row, { looking: true })) items.push(await signed(ctx, row));
      // Someone on the staff who may not read health answers tried a doctor's letter: kept on
      // record, though they are told no more than anyone.
      else if (row.object_type === HEALTH_LETTER && ctx.principal.kind === "staff") {
        ctx.auditRead?.({ refused: [row.id] });
      }
    }
    return { items };
  },
});

export const photoServe = defineOperation({
  name: "photo.serve",
  description:
    "Whether you may be sent one photo or private file now, from an address photo.open gave you: " +
    "the address is yours and has not lapsed, and you may still see the record it is on. Anything " +
    "else is not found. Every opening of a private file is recorded. The photo route " +
    "(`/api/v1/photos/<id>`) streams it. Read-only.",
  input: z.object({
    id: photoId,
    size: z.enum(PHOTO_SIZES),
    until: z.number().int(),
    signature: z.string().max(200),
  }),
  output: z.object({ key: z.string(), type: z.enum(["image/jpeg", "application/pdf"]) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = photoCaller(ctx.principal);
    const at = Date.parse(ctx.now);
    if (!caller || !ctx.photoLinks || input.until <= at || input.until > at + PHOTO_LINK_TTL_MS) {
      throw photoNotFound();
    }
    const { id, size, until } = input;
    if (!(await ctx.photoLinks.check({ id, size, until }, caller, input.signature))) {
      throw photoNotFound();
    }
    const row = await memberFile(ctx.db, id);
    const key = size === "large" ? row?.key : row?.small_key;
    // One asked to be taken down is sent only to staff who check them (who alone were given its
    // address, by photo.toCheck).
    if (!row || !key || !(await mayOpen(ctx, row, { checking: checks(ctx), looking: true }))) {
      throw photoNotFound();
    }
    // A pack role with nobody to look after reaches this for the faces on its lists alone.
    if (row.use !== "profile" && heldToRole(ctx) && !ctx.roleLooksAfter) throw photoNotFound();
    if (row.use === "private") ctx.auditRead?.({ files: [row.id], person: row.person_id });
    return { key, type: row.type };
  },
});

/** Whether the caller is staff who check what was asked to be taken down. */
function checks(ctx: HandlerContext): boolean {
  return (
    ctx.principal.kind === "staff" &&
    (ctx.user.role === "admin" || (ctx.permissionGrants ?? []).includes("photos:check"))
  );
}

// --- Taking down and deleting --------------------------------------------------------------------

export const photoDelete = defineOperation({
  name: "photo.delete",
  description:
    "Delete one of your own photos or private files for good, both its sizes, wherever you added " +
    "it. What it was on stays, without it. Returns its id.",
  input: z.object({ id: photoId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await memberFile(ctx.db, input.id);
    if (!row || !(await mayDelete(ctx, row))) throw photoNotFound();
    ctx.write(ctx.db.deleteFrom("core_member_file").where("id", "=", row.id));
    record(ctx, { object: "memberFile", id: row.id, action: "delete", diff: {} });
    return { id: row.id };
  },
});

export const photoTakeDown = defineOperation({
  name: "photo.takeDown",
  description:
    "Say you are in a shared photo you can see and want it taken down. It is hidden from everyone " +
    "at once, addresses already given out included, and staff are asked to check it. If staff " +
    "have already checked it and put it back, it is listed to be checked again and stays up until " +
    "they have. Nobody is told who asked, but the staff who check it.",
  input: z.object({ id: photoId }),
  output: z.object({ id: z.string(), hidden: z.boolean().describe("Whether it is hidden now") }),
  permission: "records:read",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await memberFile(ctx.db, input.id);
    if (row?.use !== "shared" || !(await mayOpen(ctx, row))) throw photoNotFound();
    const hidden = row.reviewed_at === null;
    const caller = ctx.principal;
    ctx.write(
      ctx.db
        .updateTable("core_member_file")
        .set({
          ...(hidden ? { hidden_at: ctx.now } : {}),
          asked_at: ctx.now,
          asked_by: caller.kind === "customer" ? caller.customerId : ctx.user.id,
        })
        .where("id", "=", row.id),
    );
    record(ctx, { object: "memberFile", id: row.id, action: "update", after: { hidden } });
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: hidden ? "A photo was taken down" : "Someone asked again about a photo",
        body: hidden
          ? "Someone in it asked. Nobody can see it until you check it."
          : "Someone in it asked for it to be taken down. You put it back before, so it is still up.",
        dedupeKey: `photo.takeDown:${row.id}:${ctx.now.slice(0, 10)}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
    return { id: row.id, hidden };
  },
});

/** The names of the people the caller may read, by id. */
async function personNames(
  ctx: HandlerContext,
  ids: readonly (string | null)[],
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => id?.startsWith("per_") === true))];
  if (!wanted.length) return new Map();
  const rows = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select(["id", "display_name"])
    .where("id", "in", jsonList(wanted))
    .execute();
  return new Map(rows.map((row) => [row.id, row.display_name]));
}

export const photoToCheck = defineOperation({
  name: "photo.toCheck",
  description:
    "The photos someone in them asked to be taken down and nobody has checked yet, the oldest " +
    "first (at most 50): which record each is on, who added it, when and by whom it was asked, " +
    "whether it is hidden, and addresses to look at it by. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      pictureOut.extend({
        object: z.string(),
        record: z.string(),
        askedAt: z.string(),
        askedBy: z.string().nullable().describe("Who asked: a person (per_…) or a staff account"),
        askedByName: z.string().nullable().describe("Their name; null when they are gone"),
        addedBy: z
          .object({ id: z.string(), name: z.string().nullable() })
          .nullable()
          .describe(
            "The person who added it, with no name when they are in the Trash; null for one the business added",
          ),
        hidden: z.boolean(),
      }),
    ),
  }),
  permission: "photos:check",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const { rows } = await sql<MemberFileRow & { asker: string | null; staff_name: string | null }>`
      SELECT f.*, coalesce(c.person_id, f.asked_by) AS asker,
        u.name AS staff_name
      FROM core_member_file f
      LEFT JOIN core_customer c ON c.id = f.asked_by
      LEFT JOIN core_user u ON u.id = f.asked_by
      WHERE f.asked_at IS NOT NULL AND (f.reviewed_at IS NULL OR f.asked_at > f.reviewed_at)
      ORDER BY f.asked_at, f.id LIMIT 50`.execute(ctx.db);
    const names = await personNames(
      ctx,
      rows.flatMap((row) => [row.asker, row.person_id]),
    );
    const items = [];
    for (const row of rows) {
      // One whose record went to the Trash meanwhile needs no checking: it opens for nobody.
      if (!(await mayOpen(ctx, row, { checking: true }))) continue;
      items.push({
        ...(await signed(ctx, row)),
        object: row.object_type as string,
        record: row.record_id as string,
        askedAt: new Date(row.asked_at as string).toISOString(),
        askedBy: row.asker,
        askedByName: row.staff_name ?? names.get(row.asker ?? "") ?? null,
        addedBy: row.person_id
          ? { id: row.person_id, name: names.get(row.person_id) ?? null }
          : null,
        hidden: row.hidden_at !== null,
      });
    }
    return { items };
  },
});

/** A shared photo on a record this member of staff may read, to put back or remove. */
async function toCheck(ctx: HandlerContext, id: string): Promise<MemberFileRow> {
  const row = await memberFile(ctx.db, id);
  if (row?.use !== "shared" || !(await mayOpen(ctx, row, { checking: true }))) {
    throw photoNotFound();
  }
  return row;
}

export const photoPutBack = defineOperation({
  name: "photo.putBack",
  description:
    "Show a photo again that someone asked to be taken down, once you have looked at it. A later " +
    "ask is listed to be checked but no longer hides it. A person only. Returns its id.",
  input: z.object({ id: photoId }),
  output: z.object({ id: z.string() }),
  permission: "photos:check",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await toCheck(ctx, input.id);
    ctx.write(
      ctx.db
        .updateTable("core_member_file")
        .set({ hidden_at: null, reviewed_at: ctx.now })
        .where("id", "=", row.id),
    );
    record(ctx, { object: "memberFile", id: row.id, action: "update", after: { hidden: false } });
    return { id: row.id };
  },
});

export const photoRemove = defineOperation({
  name: "photo.remove",
  description:
    "Delete a shared photo for good, both its sizes: one someone asked to be taken down, or any " +
    "other that should not be there. What it was on stays, without it. It does not go to the " +
    "Trash. A person only. Returns its id.",
  input: z.object({ id: photoId }),
  output: z.object({ id: z.string() }),
  permission: "photos:check",
  risk: "destructive",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await toCheck(ctx, input.id);
    ctx.write(ctx.db.deleteFrom("core_member_file").where("id", "=", row.id));
    record(ctx, { object: "memberFile", id: row.id, action: "delete", diff: {} });
    return { id: row.id };
  },
});

// --- Profile pictures ----------------------------------------------------------------------------

async function profileRow(ctx: HandlerContext, person: string) {
  return (await ctx.db
    .selectFrom("core_member_file")
    .selectAll()
    .where("use", "=", "profile")
    .where("person_id", "=", person)
    .executeTakeFirst()) as MemberFileRow | undefined;
}

export const photoProfileGet = defineOperation({
  name: "photo.profile.get",
  description:
    "The profile pictures of these people (at most 50), as addresses for you alone: your own and " +
    "a linked child's, or, for staff, anyone's they may read (a role held to today: whoever " +
    "is on one of today's lists). Someone with none, or whose picture you may not see, is left out. Without people, your own. Read-only.",
  input: z.object({ people: z.array(personId).min(1).max(50).optional() }),
  output: z.object({ items: z.array(pictureOut.extend({ person: z.string() })) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = ctx.principal;
    const people = input.people ?? (caller.kind === "customer" ? [caller.personId] : []);
    const items = [];
    for (const person of new Set(people)) {
      const row = await profileRow(ctx, person);
      if (row && (await mayOpen(ctx, row))) items.push({ ...(await signed(ctx, row)), person });
    }
    return { items };
  },
});

export const photoProfileRemove = defineOperation({
  name: "photo.profile.remove",
  description:
    "Delete a profile picture for good, both its sizes: your own or a linked child's, or, for " +
    "staff, one of a person they may read. Returns whose it was.",
  input: z.object({ person: personId.optional().describe("Whose, when it is not yours") }),
  output: z.object({ person: z.string() }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = ctx.principal;
    const person = input.person ?? (caller.kind === "customer" ? caller.personId : undefined);
    if (!person) throw new ValidationError("Say whose this is", { field: "person" });
    const row = await profileRow(ctx, person);
    if (!row || !(await mayOpen(ctx, row))) throw photoNotFound();
    ctx.write(ctx.db.deleteFrom("core_member_file").where("id", "=", row.id));
    record(ctx, { object: "memberFile", id: row.id, action: "delete", diff: {} });
    return { person };
  },
});

// --- Children ------------------------------------------------------------------------------------

/** What the Community page says beside the switch, kept here so that no page leaves it out. */
export const CHILDREN_SHARE_WARNING =
  "Ask a lawyer before you turn this on. The law on children's photos is different from place to " +
  "place, and you may need a parent's written yes for every child.";

const settingsOut = z.object({
  childrenMayShare: z
    .boolean()
    .describe("Whether a child's own account may share photos in posts and chats"),
  warning: z.string().describe("Shown beside the switch, always"),
});

export const photoSettingsGet = defineOperation({
  name: "photo.settings.get",
  description:
    "Whether children's accounts may share photos (off until a person turns it on), and the " +
    "warning shown beside the switch. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    return {
      childrenMayShare: await childrenMayShare(ctx.db),
      warning: CHILDREN_SHARE_WARNING,
    };
  },
});

export const photoSettingsSet = defineOperation({
  name: "photo.settings.set",
  description:
    "Turn on or off whether children's accounts may share photos in posts and chats. Off until a " +
    "human admin turns it on: ask a lawyer first. A child's private files and profile picture, " +
    "which only their parent and staff see, are not changed by it.",
  input: z.object({ childrenMayShare: z.boolean() }),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await childrenMayShare(ctx.db);
    const value = JSON.stringify({ childrenMayShare: input.childrenMayShare });
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: MEMBER_PHOTOS_SETTING, value, updated_at: ctx.now })
        .onConflict((oc) => oc.column("key").doUpdateSet({ value, updated_at: ctx.now })),
    );
    ctx.recordChange({
      object: "settings",
      id: MEMBER_PHOTOS_SETTING,
      action: "update",
      before: { childrenMayShare: before },
      after: { childrenMayShare: input.childrenMayShare },
    });
    return { childrenMayShare: input.childrenMayShare, warning: CHILDREN_SHARE_WARNING };
  },
});

export const photoOperations = [
  photoCheckUpload,
  photoUpload,
  photoOpen,
  photoServe,
  photoDelete,
  photoTakeDown,
  photoToCheck,
  photoPutBack,
  photoRemove,
  photoProfileGet,
  photoProfileRemove,
  photoSettingsGet,
  photoSettingsSet,
] as const;
