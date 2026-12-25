// Screens (stage 83 step 4; ADRs 1030 and 1032): the TV on the wall, an enrolled device of use
// `screen` (ADR 0780), paired by the code it shows, showing one view a pack declares.
//
//   screen.pairStart  the desk origin only, the public: a TV at /screen with no credential asks to
//                     be paired; answers a 6-character code to show, and keeps a secret in a cookie
//   screen.pairPoll   the desk origin only, the public: the TV asks whether an admin has typed its
//                     code; once one has, it becomes that screen (its device credential, as /enrol)
//   screen.pair       an admin who is a person (users:manage): types the code a TV shows, with a
//                     name; wrong codes lock them out for a while. Every admin is told
//   screen.list       staff with screens:control: the screens, what each shows, and the views
//   screen.show       staff with screens:control: puts a view on a screen, its arguments parsed
//   screen.current    the screen itself (the device audience): what it shows, live
//   screen.select     the screen itself: shows a view that declares selfSelect (its remote; ADR
//                     0781's note of 2026-12-09), on itself only; or runs one that declares `over`
//                     over it (a timer over a class's program; migration 1880). Given the version
//                     it chose on, refused when the screen has moved on since (a TV back online
//                     replaying its remote never undoes what staff did meanwhile)
//
// What a screen reads beyond these is the device check's (devices/caller.ts): the read tool of the
// view it shows, with exactly the arguments it shows. Showing changes announce the screen's live
// topic, so its page reads again at once.
import { jsonColumn } from "@composable-os/db";
import { z } from "zod";
import {
  adminNotice,
  deskRequestOf,
  ENROL_MS,
  lapsed,
  noticeTime,
  runNow,
  userNamesOf,
} from "../devices/devices.ts";
import {
  listScreenViews,
  loadScreenView,
  parseViewArgs,
  type ScreenView,
  screenTopic,
} from "../devices/screens.ts";
import {
  normaliseCode,
  randomCode,
  randomSecret,
  SCREEN_CODE_LENGTH,
  secretHash,
} from "../devices/secret.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  OperationError,
  RateLimitedError,
  ValidationError,
} from "../errors.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { orgReader } from "../visibility/index.ts";
import { deskOf } from "./device.ts";
import { liveMedia } from "./media.ts";

/** How long a pairing code is good for. */
export const PAIRING_MS = 10 * 60_000;
/** The most pairings one network address may ask for in PAIRING_MS. */
export const PAIRINGS_PER_ADDRESS = 10;
/** Wrong codes an admin may type in PAIR_LOCK_MS before being locked out for as long. */
export const PAIR_BAD_CODES = 5;
export const PAIR_LOCK_MS = 10 * 60_000;
/** The most screens a list reads (a business has a handful). */
const SCREEN_LIST_LIMIT = 100;

const deviceId = z.string().min(1).max(64).describe("The screen (dev_…)");
const viewKey = z
  .string()
  .min(3)
  .max(81)
  .describe("The view, <pack>.<view>, as an installed pack declares it (screen.list lists them)");
const args = z
  .record(z.string(), z.unknown())
  .optional()
  .describe("The view's arguments: its read tool's input (none for a view that takes none)");

const showingOut = z.object({
  view: z.string(),
  label: z.string(),
  args: z.record(z.string(), z.unknown()),
  setAt: z.string(),
  setBy: z.object({
    kind: z.enum(["staff", "screen"]),
    name: z.string(),
  }),
});
type ShowingOut = z.infer<typeof showingOut>;

/** A screen's settings (migration 1631), as answered. */
const settingsOut = z.object({
  home: z
    .object({ view: z.string(), label: z.string(), args: z.record(z.string(), z.unknown()) })
    .nullable()
    .describe("The view it goes back to (the remote's Back, and each morning); none: its menu"),
  idle: z
    .object({ from: z.string(), until: z.string() })
    .nullable()
    .describe("Local times (the business's zone) it shows its quiet page between; none: never"),
  intervalSeconds: z.number().describe("How long each slide (or person, in a carousel) shows"),
});
type SettingsOut = z.infer<typeof settingsOut>;

/** The interval a screen with no settings turns a carousel at (stage 83: 15 seconds). */
export const SCREEN_INTERVAL_SECONDS = 15;

/** A screen's settings (none set: no home view, no idle hours, the default interval). */
async function settingsOf(ctx: HandlerContext, deviceId: string): Promise<SettingsOut> {
  const row = await ctx.db
    .selectFrom("core_screen_settings")
    .selectAll()
    .where("device_id", "=", deviceId)
    .executeTakeFirst();
  const view = row?.home_view ? await loadScreenView(ctx.db, row.home_view) : null;
  return {
    home:
      view && row?.home_args
        ? {
            view: view.key,
            label: view.label,
            args: jsonColumn<Record<string, unknown>>(row.home_args),
          }
        : null,
    idle: row?.idle_from && row.idle_until ? { from: row.idle_from, until: row.idle_until } : null,
    intervalSeconds: row?.interval_seconds ?? SCREEN_INTERVAL_SECONDS,
  };
}

const localTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A local time, HH:MM (24-hour)")
  .describe("A local time in the business's time zone, HH:MM");

const viewOut = z.object({
  key: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  selfSelect: z.boolean().describe("The screen may choose it itself, from its remote"),
  over: z.boolean().describe("It may run over the view a screen shows (a timer)"),
});

/** A device row's showing, as answered; null when it shows nothing or its view is not installed. */
async function showingOf(
  ctx: HandlerContext,
  row: {
    id: string;
    showing_view: string | null;
    showing_args: string | null;
    showing_by: string | null;
    showing_at: string | null;
  },
  view: ScreenView | null,
): Promise<ShowingOut | null> {
  if (!row.showing_view || !row.showing_args || !row.showing_at || !view) return null;
  const byScreen = row.showing_by === row.id;
  const names = byScreen ? new Map<string, string>() : await userNamesOf(ctx.db, [row.showing_by]);
  return {
    view: view.key,
    label: view.label,
    args: jsonColumn<Record<string, unknown>>(row.showing_args),
    setAt: row.showing_at,
    setBy: byScreen
      ? { kind: "screen", name: "This screen" }
      : { kind: "staff", name: names.get(row.showing_by ?? "") ?? "Someone on the staff" },
  };
}

type DeviceRow = {
  id: string;
  showing_view: string | null;
  showing_args: string | null;
  showing_by: string | null;
  showing_at: string | null;
  over_view: string | null;
  over_args: string | null;
  over_by: string | null;
  over_at: string | null;
};

/** A device row's view running over its showing (migration 1880), as answered; or null. */
async function overOf(ctx: HandlerContext, row: DeviceRow): Promise<ShowingOut | null> {
  if (!row.over_view) return null;
  const view = await loadScreenView(ctx.db, row.over_view);
  if (!view?.over) return null;
  return showingOf(
    ctx,
    {
      id: row.id,
      showing_view: row.over_view,
      showing_args: row.over_args,
      showing_by: row.over_by,
      showing_at: row.over_at,
    },
    view,
  );
}

/** What the screen shows, as one value that changes whenever either slot changes. */
const versionOf = (row: DeviceRow) => `${row.showing_at ?? "-"} ${row.over_at ?? "-"}`;

/** Writes the view running over `deviceId`'s showing (null: none) and announces it. */
function setOver(
  ctx: HandlerContext,
  id: string,
  over: { view: ScreenView; argsJson: string } | null,
  by: string,
): void {
  ctx.write(
    ctx.db
      .updateTable("core_device")
      .set({
        over_view: over?.view.key ?? null,
        over_args: over?.argsJson ?? null,
        over_by: by,
        over_at: ctx.now,
      })
      .where("id", "=", id)
      .where("use", "=", "screen")
      .where("revoked_at", "is", null),
  );
  ctx.live?.relay([screenTopic(id)]);
}

/** The view `key` that may run over a screen's view, with its arguments parsed; or a refusal. */
async function overView(ctx: HandlerContext, key: string, args: Record<string, unknown>) {
  const view = await installedView(ctx, key);
  if (!view.over) {
    throw new ValidationError(`${view.label} does not run over another view.`, {
      field: "over",
      rule: "screen_over",
    });
  }
  return { view, argsJson: await parseViewArgs(ctx.db, view, args) };
}

const overIn = z
  .object({ view: viewKey, args })
  .strict()
  .nullable()
  .optional()
  .describe("A view to run over what it shows (one that declares over, a timer); null: none");

/** The screen `id`, paired and not revoked; or why not. */
async function liveScreen(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_device")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row || row.use !== "screen") throw new NotFoundError("screen", id);
  if (row.revoked_at) {
    throw new ConflictError("This screen was revoked: pair it again.", { rule: "device_revoked" });
  }
  if (!row.claimed_at) {
    throw new ConflictError("This screen has not finished pairing yet.", {
      rule: "screen_not_paired",
    });
  }
  return row;
}

/** The view `key`, installed now, or a refusal naming it. */
async function installedView(ctx: HandlerContext, key: string): Promise<ScreenView> {
  const view = await loadScreenView(ctx.db, key);
  if (!view) {
    throw new ValidationError(`No installed pack declares the screen view ${key}.`, {
      field: "view",
      rule: "screen_view",
    });
  }
  return view;
}

/** Writes what `deviceId` shows and announces it to the screen's page. */
function setShowing(
  ctx: HandlerContext,
  id: string,
  view: ScreenView,
  argsJson: string,
  by: string,
): void {
  ctx.write(
    ctx.db
      .updateTable("core_device")
      .set({ showing_view: view.key, showing_args: argsJson, showing_by: by, showing_at: ctx.now })
      .where("id", "=", id)
      .where("use", "=", "screen")
      .where("revoked_at", "is", null),
  );
  ctx.live?.relay([screenTopic(id)]);
}

export const screenPairStart = defineOperation({
  name: "screen.pairStart",
  description:
    "On the desk origin's /screen: a TV with no credential asks to be paired as a screen. Answers " +
    "a 6-character code to show, good for 10 minutes; the TV keeps the pairing's secret in a " +
    "cookie its page never reads. An admin types the code in Settings. Limited per network address.",
  input: z.object({}).strict(),
  output: z.object({
    code: z.string().describe("The code to show on the TV"),
    expiresAt: z.string(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["public"],
  hostInternal: true,
  deskOnly: true,
  mcp: { expose: false },
  redactResult: ["code"],
  auditSummary: () => ({}),
  async handler(_input, ctx) {
    const { desk, request } = deskRequestOf(ctx.desk);
    // A browser that is already an enrolled device stays the device it is.
    if (request.credential && request.credential.length <= 200) {
      const held = await ctx.db
        .selectFrom("core_device")
        .select(["name", "use"])
        .where(
          "credential_hash",
          "=",
          await secretHash(desk.secret, "credential", request.credential),
        )
        .where("revoked_at", "is", null)
        .executeTakeFirst();
      if (held) {
        throw new ConflictError(`This browser is already enrolled as ${held.name}.`, {
          rule: "device_enrolled",
        });
      }
    }
    // Counted by a keyed hash of the address, never the address (stage 23 criterion 14).
    const addressKey = request.address
      ? await secretHash(desk.secret, "screen-address", request.address)
      : null;
    const since = new Date(Date.parse(ctx.now) - PAIRING_MS).toISOString();
    const asked = await ctx.db
      .selectFrom("core_screen_pairing")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("address_key", addressKey === null ? "is" : "=", addressKey)
      .where("created_at", ">", since)
      .executeTakeFirst();
    if (Number(asked?.n ?? 0) >= PAIRINGS_PER_ADDRESS) {
      throw new RateLimitedError("Too many pairings asked for from here; try again in a while.", {
        retryAfterSeconds: Math.ceil(PAIRING_MS / 1000),
        rule: "screen_pairing_limit",
      });
    }
    let code = randomCode(SCREEN_CODE_LENGTH);
    let codeHash = await secretHash(desk.secret, "screen-code", code);
    // A code still waiting is never handed out twice.
    for (let tries = 0; tries < 3; tries++) {
      const taken = await ctx.db
        .selectFrom("core_screen_pairing")
        .select("id")
        .where("code_hash", "=", codeHash)
        .executeTakeFirst();
      if (!taken) break;
      code = randomCode(SCREEN_CODE_LENGTH);
      codeHash = await secretHash(desk.secret, "screen-code", code);
    }
    const secret = randomSecret();
    const expiresAt = new Date(Date.parse(ctx.now) + PAIRING_MS).toISOString();
    const dayAgo = new Date(Date.parse(ctx.now) - 24 * 60 * 60_000).toISOString();
    ctx.write(
      // Pairings a day past their time are of no use to anyone.
      ctx.db.deleteFrom("core_screen_pairing").where("expires_at", "<", dayAgo),
      ctx.db.insertInto("core_screen_pairing").values({
        id: newId("screenPairing"),
        code_hash: codeHash,
        secret_hash: await secretHash(desk.secret, "screen-pairing", secret),
        address_key: addressKey,
        created_at: ctx.now,
        expires_at: expiresAt,
      }),
    );
    request.issue({ pairing: secret });
    return { code, expiresAt };
  },
});

export const screenPairPoll = defineOperation({
  name: "screen.pairPoll",
  description:
    "On the desk origin's /screen: the TV asks whether an admin has typed its code. Once one has, " +
    "this browser becomes that screen: the host sets its device credential in a cookie, as " +
    "/enrol does. Answers none (no pairing asked for), waiting, expired or paired.",
  input: z.object({}).strict(),
  output: z.object({
    state: z.enum(["none", "waiting", "expired", "paired"]),
    name: z.string().nullable().describe("Once paired: the name the admin gave the screen"),
    expiresAt: z.string().nullable(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["public"],
  hostInternal: true,
  deskOnly: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ state: output.state }),
  async handler(_input, ctx) {
    const { desk, request } = deskRequestOf(ctx.desk);
    const secret = request.pairing;
    if (!secret || secret.length > 200)
      return { state: "none" as const, name: null, expiresAt: null };
    const secretHashed = await secretHash(desk.secret, "screen-pairing", secret);
    const pairing = await ctx.db
      .selectFrom("core_screen_pairing")
      .selectAll()
      .where("secret_hash", "=", secretHashed)
      .executeTakeFirst();
    const expired = { state: "expired" as const, name: null, expiresAt: null };
    if (!pairing) {
      request.issue({ pairing: null });
      return expired;
    }
    if (!pairing.device_id) {
      if (Date.parse(pairing.expires_at) <= Date.parse(ctx.now)) {
        request.issue({ pairing: null });
        return expired;
      }
      return { state: "waiting" as const, name: null, expiresAt: pairing.expires_at };
    }
    const device = await ctx.db
      .selectFrom("core_device")
      .selectAll()
      .where("id", "=", pairing.device_id)
      .where("enrol_code_hash", "=", secretHashed)
      .executeTakeFirst();
    if (
      !device ||
      device.use !== "screen" ||
      device.revoked_at ||
      device.claimed_at ||
      Date.parse(device.enrol_expires_at) <= Date.parse(ctx.now)
    ) {
      request.issue({ pairing: null });
      return expired;
    }
    const credential = randomSecret();
    const credentialHash = await secretHash(desk.secret, "credential", credential);
    const userAgent = request.userAgent ? request.userAgent.slice(0, 400) : null;
    const address = request.address ? request.address.slice(0, 64) : null;
    ctx.write(
      ctx.db
        .updateTable("core_device")
        .set({
          claimed_at: ctx.now,
          enrol_code_hash: null,
          credential_hash: credentialHash,
          rotated_at: ctx.now,
          last_seen_at: ctx.now,
          claim_user_agent: userAgent,
          claim_address: address,
          last_user_agent: userAgent,
          last_address: address,
        })
        .where("id", "=", device.id)
        .where("enrol_code_hash", "=", secretHashed)
        .where("claimed_at", "is", null)
        .where("revoked_at", "is", null),
      // Of two browsers holding one pairing at once, the one that lost is refused (migration
      // 1130's guard), never answered with a credential that matches no device.
      ctx.db.insertInto("core_device_guard").values({
        device_id: device.id,
        credential_hash: credentialHash,
      }),
    );
    request.issue({ credential, pairing: null });
    return { state: "paired" as const, name: device.name, expiresAt: null };
  },
});

export const screenPair = defineOperation({
  name: "screen.pair",
  description:
    "Pair a TV as one of the business's screens: type the 6-character code it shows at the desk's " +
    "/screen, with a name for it. The TV becomes the screen at its next check. Five wrong codes in " +
    "ten minutes lock you out for ten minutes. Every admin is told. An admin who is a person only.",
  input: z
    .object({
      code: z.string().min(1).max(20).describe("The code the TV shows"),
      name: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe('What the screen is called ("Front desk TV")'),
    })
    .strict(),
  output: z.object({
    id: z.string(),
    name: z.string(),
  }),
  permission: "users:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["code"],
  auditSummary: (output) => ({ deviceId: output.id }),
  async handler(input, ctx) {
    if (ctx.actor !== "human") throw new ForbiddenError("Only a person pairs a screen");
    const desk = deskOf(ctx);
    const lock = await ctx.db
      .selectFrom("core_screen_pair_lock")
      .selectAll()
      .where("user_id", "=", ctx.user.id)
      .executeTakeFirst();
    if (lock?.locked_until && Date.parse(lock.locked_until) > Date.parse(ctx.now)) {
      throw new ForbiddenError(
        `Too many wrong codes: try again after ${noticeTime(lock.locked_until)}.`,
        { rule: "screen_pair_locked", lockedUntil: lock.locked_until },
      );
    }
    const codeHash = await secretHash(desk.secret, "screen-code", normaliseCode(input.code));
    const pairing = await ctx.db
      .selectFrom("core_screen_pairing")
      .selectAll()
      .where("code_hash", "=", codeHash)
      .where("device_id", "is", null)
      .where("expires_at", ">", ctx.now)
      .executeTakeFirst();
    if (!pairing) {
      // Counted at once: a refused call commits nothing of its own batch.
      const windowOpen =
        lock?.bad_codes_since &&
        Date.parse(ctx.now) - Date.parse(lock.bad_codes_since) < PAIR_LOCK_MS;
      const bad = (windowOpen ? (lock?.bad_codes ?? 0) : 0) + 1;
      const lockedUntil =
        bad >= PAIR_BAD_CODES ? new Date(Date.parse(ctx.now) + PAIR_LOCK_MS).toISOString() : null;
      await runNow(ctx.db, [
        ctx.db
          .insertInto("core_screen_pair_lock")
          .values({
            user_id: ctx.user.id,
            bad_codes: lockedUntil ? 0 : bad,
            bad_codes_since: lockedUntil ? null : windowOpen ? lock?.bad_codes_since : ctx.now,
            locked_until: lockedUntil,
          })
          .onConflict((oc) =>
            oc.column("user_id").doUpdateSet({
              bad_codes: lockedUntil ? 0 : bad,
              bad_codes_since: lockedUntil
                ? null
                : windowOpen
                  ? (lock?.bad_codes_since ?? ctx.now)
                  : ctx.now,
              locked_until: lockedUntil,
            }),
          ),
      ]);
      throw new ValidationError(
        "That code is not right, or it has run out. Check the code on the TV.",
        { rule: "screen_code", field: "code" },
      );
    }
    const id = newId("device");
    ctx.write(
      // The screen waits for the TV's next check (screen.pairPoll), which claims it with the
      // pairing's secret: its enrolment code is the pairing secret's own HMAC.
      ctx.db.insertInto("core_device").values({
        id,
        name: input.name,
        use: "screen",
        role: null,
        enrolled_by: ctx.user.id,
        enrolled_at: ctx.now,
        enrol_code_hash: pairing.secret_hash,
        enrol_expires_at: new Date(Date.parse(ctx.now) + ENROL_MS).toISOString(),
      }),
      ctx.db
        .updateTable("core_screen_pairing")
        .set({ device_id: id, paired_by: ctx.user.id, paired_at: ctx.now })
        .where("id", "=", pairing.id)
        .where("device_id", "is", null),
      ctx.db.deleteFrom("core_screen_pair_lock").where("user_id", "=", ctx.user.id),
      ...(await adminNotice(ctx.db, ctx.now, {
        title: `${ctx.user.name} paired a screen, ${input.name}, at ${noticeTime(ctx.now)}`,
        body:
          "Every admin is told when a screen is paired as the business's own. If you did not " +
          "expect it, revoke it in Settings, Devices.",
      })),
    );
    return { id, name: input.name };
  },
});

export const screenList = defineOperation({
  name: "screen.list",
  description:
    "The business's screens (TVs paired by a code): each one's name, when it was last seen, and " +
    "what it shows now (the view, its arguments, who put it there and when); and every view the " +
    "installed packs declare for screens, saying which a screen may choose itself from its remote. " +
    "Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    screens: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        paired: z.boolean().describe("The TV has finished pairing"),
        lastSeenAt: z.string().nullable(),
        state: z.enum(["active", "lapsed"]),
        showing: showingOut.nullable(),
        over: showingOut.nullable().describe("A view running over what it shows (a timer)"),
        settings: settingsOut,
      }),
    ),
    views: z.array(viewOut),
    now: z
      .string()
      .describe(
        "The host's time: a timer started or paused from here is timed by it, as a screen's is",
      ),
  }),
  permission: "screens:control",
  risk: "read",
  async handler(_input, ctx) {
    const rows = await ctx.db
      .selectFrom("core_device")
      .selectAll()
      .where("use", "=", "screen")
      .where("revoked_at", "is", null)
      .orderBy("name")
      .limit(SCREEN_LIST_LIMIT)
      .execute();
    const views = await listScreenViews(ctx.db);
    const byKey = new Map(views.map((v) => [v.key, v]));
    const screens = [];
    for (const row of rows) {
      screens.push({
        id: row.id,
        name: row.name,
        paired: Boolean(row.claimed_at),
        lastSeenAt: row.last_seen_at,
        state: row.claimed_at && lapsed(row, ctx.now) ? ("lapsed" as const) : ("active" as const),
        showing: await showingOf(ctx, row, byKey.get(row.showing_view ?? "") ?? null),
        over: await overOf(ctx, row),
        settings: await settingsOf(ctx, row.id),
      });
    }
    return {
      now: ctx.now,
      screens,
      views: views.map((v) => ({
        key: v.key,
        label: v.label,
        description: v.description,
        selfSelect: v.selfSelect,
        over: v.over,
      })),
    };
  },
});

export const screenShow = defineOperation({
  name: "screen.show",
  description:
    "Put a view on a screen (the TV on the wall): one of the views the installed packs declare " +
    "(screen.list lists them), with its arguments (which class, which day); and run a view that " +
    "declares over (a timer) over it, or stop the one running (over: null). The screen follows " +
    "within a second or two. Staff with screens:control.",
  input: z
    .object({ deviceId, view: viewKey.optional(), args, over: overIn })
    .strict()
    .refine((v) => v.view !== undefined || v.over !== undefined, {
      message: "Give a view to show, or one to run over it (over), or both",
    }),
  output: z.object({
    deviceId: z.string(),
    showing: showingOut.nullable(),
    over: showingOut.nullable(),
  }),
  permission: "screens:control",
  risk: "write",
  auditSummary: (output) => ({
    deviceId: output.deviceId,
    view: output.showing?.view ?? null,
    over: output.over?.view ?? null,
  }),
  async handler(input, ctx) {
    const row = await liveScreen(ctx, input.deviceId);
    const by = { kind: "staff" as const, name: ctx.user.name };
    let showing = await showingOf(
      ctx,
      row,
      row.showing_view ? await loadScreenView(ctx.db, row.showing_view) : null,
    );
    if (input.view !== undefined) {
      const view = await installedView(ctx, input.view);
      const argsJson = await parseViewArgs(ctx.db, view, input.args ?? {});
      setShowing(ctx, row.id, view, argsJson, ctx.user.id);
      showing = {
        view: view.key,
        label: view.label,
        args: JSON.parse(argsJson) as Record<string, unknown>,
        setAt: ctx.now,
        setBy: by,
      };
    }
    let over = await overOf(ctx, row);
    if (input.over !== undefined) {
      const next = input.over ? await overView(ctx, input.over.view, input.over.args ?? {}) : null;
      setOver(ctx, row.id, next, ctx.user.id);
      over = next
        ? {
            view: next.view.key,
            label: next.view.label,
            args: JSON.parse(next.argsJson) as Record<string, unknown>,
            setAt: ctx.now,
            setBy: by,
          }
        : null;
    }
    return { deviceId: row.id, showing, over };
  },
});

export const screenConfigure = defineOperation({
  name: "screen.configure",
  description:
    "Set a screen's settings (the TV on the wall): its home view (where its remote's Back goes, " +
    "and what it shows each morning) with that view's arguments, the hours it shows its quiet " +
    "page (local times in the business's time zone; until may be past midnight), and how many " +
    "seconds each slide shows. Replaces all three: leave homeView or idle out for none. Staff " +
    "with screens:control.",
  input: z
    .object({
      deviceId,
      homeView: viewKey.optional().describe("The home view; left out, the screen's menu"),
      homeArgs: args.describe("The home view's arguments (its read tool's input)"),
      idle: z
        .object({ from: localTime, until: localTime })
        .refine((v) => v.from !== v.until, "From and until must differ")
        .optional()
        .describe("When it shows its quiet page; left out, never"),
      intervalSeconds: z
        .number()
        .int()
        .min(5)
        .max(300)
        .optional()
        .describe(`Seconds each slide shows (5 to 300; ${SCREEN_INTERVAL_SECONDS} left out)`),
    })
    .strict(),
  output: z.object({ deviceId: z.string(), settings: settingsOut }),
  permission: "screens:control",
  risk: "write",
  auditSummary: (output) => ({
    deviceId: output.deviceId,
    home: output.settings.home?.view ?? null,
  }),
  async handler(input, ctx) {
    const row = await liveScreen(ctx, input.deviceId);
    let home: { view: ScreenView; args: string } | null = null;
    if (input.homeView !== undefined) {
      const view = await installedView(ctx, input.homeView);
      home = { view, args: await parseViewArgs(ctx.db, view, input.homeArgs ?? {}) };
    } else if (input.homeArgs !== undefined) {
      throw new ValidationError("Arguments without a home view: name the view too.", {
        field: "homeArgs",
        rule: "screen_args",
      });
    }
    const values = {
      home_view: home?.view.key ?? null,
      home_args: home?.args ?? null,
      idle_from: input.idle?.from ?? null,
      idle_until: input.idle?.until ?? null,
      interval_seconds: input.intervalSeconds ?? SCREEN_INTERVAL_SECONDS,
      updated_by: ctx.user.id,
      updated_at: ctx.now,
    };
    ctx.write(
      ctx.db
        .insertInto("core_screen_settings")
        .values({ device_id: row.id, ...values })
        .onConflict((oc) => oc.column("device_id").doUpdateSet(values)),
    );
    // The screen reads its settings with what it shows: it hears at once.
    ctx.live?.relay([screenTopic(row.id)]);
    return {
      deviceId: row.id,
      settings: {
        home: home
          ? {
              view: home.view.key,
              label: home.view.label,
              args: JSON.parse(home.args) as Record<string, unknown>,
            }
          : null,
        idle: input.idle ?? null,
        intervalSeconds: values.interval_seconds,
      },
    };
  },
});

/** The screen this device call comes from, or a refusal (a device holding a role is not one). */
function callingScreen(ctx: HandlerContext): string {
  const caller = ctx.principal;
  if (caller.kind !== "device" || caller.use !== "screen") {
    throw new ForbiddenError("Only a screen calls this", { rule: "screen_view" });
  }
  return caller.deviceId;
}

export const screenCurrent = defineOperation({
  name: "screen.current",
  description:
    "Called by a screen (the TV) on the desk origin: what it shows now, the view's block and read " +
    "tool and the exact arguments to read it with, and the views it may choose itself from its " +
    "remote. Live: the screen hears at once when staff or its remote change it. Only the screen " +
    "itself.",
  input: z.object({}).strict(),
  output: z.object({
    name: z.string().describe("The name an admin gave the screen"),
    showing: showingOut
      .extend({
        block: z.string().describe("The web block that draws the view"),
        export: z.string().describe("The component the block exports"),
        read: z.string().describe("The read tool to call, with exactly args"),
      })
      .nullable(),
    over: showingOut
      .extend({ block: z.string(), export: z.string(), read: z.string() })
      .nullable()
      .describe("A view running over what it shows (a timer), read as showing is"),
    version: z
      .string()
      .describe("Changes whenever what it shows changes: screen.select's basis, on a replay"),
    selectable: z.array(viewOut).describe("Views the screen may choose itself (screen.select)"),
    settings: settingsOut,
    business: z.string().nullable().describe("The business's name, for the screen's quiet page"),
    logo: z
      .string()
      .nullable()
      .describe(
        "The business's logo (a data: picture), for the screen's home, message and quiet page",
      ),
    zone: z.string().describe("The business's time zone: the screen's clock and its idle hours"),
    now: z.string().describe("The host's time, so the screen's clock and timer agree with it"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["device"],
  hostInternal: true,
  live: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const id = callingScreen(ctx);
    const row = await liveScreen(ctx, id);
    const view = row.showing_view ? await loadScreenView(ctx.db, row.showing_view) : null;
    const showing = await showingOf(ctx, row, view);
    const over = await overOf(ctx, row);
    const overView = over ? await loadScreenView(ctx.db, over.view) : null;
    ctx.live?.watchScreen(id);
    const views = await listScreenViews(ctx.db);
    const general = await loadGeneralSettings(ctx.db);
    return {
      name: row.name,
      showing:
        showing && view
          ? { ...showing, block: view.block, export: view.export, read: view.read }
          : null,
      over:
        over && overView
          ? { ...over, block: overView.block, export: overView.export, read: overView.read }
          : null,
      version: versionOf(row),
      settings: await settingsOf(ctx, id),
      business: general.orgName,
      logo: general.logo,
      zone: general.timezone,
      now: ctx.now,
      selectable: views
        .filter((v) => v.selfSelect)
        .map((v) => ({
          key: v.key,
          label: v.label,
          description: v.description,
          selfSelect: true,
          over: v.over,
        })),
    };
  },
});

export const screenSelect = defineOperation({
  name: "screen.select",
  description:
    "Called by a screen (the TV) from its remote: show a view that declares selfSelect (one about " +
    "no one person: the timer, the slides, a class's program), with its arguments, on this screen " +
    "only; and run one that declares over (a timer) over it, or stop it (over: null). Given basis " +
    "(the version it chose on), refused when the screen has changed since, so a TV back online " +
    "never undoes what staff did while it was away. A view about one person is staff's to put on " +
    "a screen (screen.show). Only the screen itself.",
  input: z
    .object({
      view: viewKey.optional(),
      args,
      over: overIn,
      basis: z
        .string()
        .max(80)
        .optional()
        .describe("screen.current's version the choice was made on; refused if it has changed"),
      deviceId: deviceId.optional().describe("This screen; any other is refused"),
    })
    .strict()
    .refine((v) => v.view !== undefined || v.over !== undefined, {
      message: "Give a view to show, or one to run over it (over), or both",
    }),
  output: z.object({
    showing: showingOut.nullable(),
    over: showingOut.nullable(),
    version: z.string(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["device"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output) => ({
    view: output.showing?.view ?? null,
    over: output.over?.view ?? null,
  }),
  async handler(input, ctx) {
    const id = callingScreen(ctx);
    if (input.deviceId !== undefined && input.deviceId !== id) {
      throw new ForbiddenError("A screen chooses what it shows itself, never another's.", {
        rule: "screen_own",
      });
    }
    const row = await liveScreen(ctx, id);
    if (input.basis !== undefined && input.basis !== versionOf(row)) {
      throw new ConflictError("What this screen shows changed since: read it again.", {
        rule: "screen_moved",
      });
    }
    const by = { kind: "screen" as const, name: "This screen" };
    let showing = await showingOf(
      ctx,
      row,
      row.showing_view ? await loadScreenView(ctx.db, row.showing_view) : null,
    );
    let showingAt = row.showing_at;
    if (input.view !== undefined) {
      const view = await installedView(ctx, input.view);
      if (!view.selfSelect) {
        throw new ForbiddenError(
          `${view.label} is put on a screen by staff: a screen chooses only a view about no one person.`,
          { rule: "screen_self_select" },
        );
      }
      const argsJson = await parseViewArgs(ctx.db, view, input.args ?? {});
      setShowing(ctx, id, view, argsJson, id);
      showing = {
        view: view.key,
        label: view.label,
        args: JSON.parse(argsJson) as Record<string, unknown>,
        setAt: ctx.now,
        setBy: by,
      };
      showingAt = ctx.now;
    }
    let over = await overOf(ctx, row);
    let overAt = row.over_at;
    if (input.over !== undefined) {
      const next = input.over ? await overView(ctx, input.over.view, input.over.args ?? {}) : null;
      setOver(ctx, id, next, id);
      over = next
        ? {
            view: next.view.key,
            label: next.view.label,
            args: JSON.parse(next.argsJson) as Record<string, unknown>,
            setAt: ctx.now,
            setBy: by,
          }
        : null;
      overAt = ctx.now;
    }
    return {
      showing,
      over,
      version: versionOf({ ...row, showing_at: showingAt, over_at: overAt }),
    };
  },
});

/** A media library id, as a slide names one (`/api/media/<id>`). */
const PICTURE_ID = /^med_[A-Za-z0-9]{1,60}$/;

/** The largest picture a screen is handed (a slide's photo is far smaller). */
export const SCREEN_PICTURE_MAX_BYTES = 8 * 1024 * 1024;

export const screenPicture = defineOperation({
  name: "screen.picture",
  description:
    "Called by a screen (the TV) on the desk origin: one picture of the media library, as base64 " +
    "with its type, for a slide it draws. A slide's frame is sandboxed and loads nothing from the " +
    "host itself, so the screen's page fetches each picture a slide names (/api/media/<id>) and " +
    "hands the frame its own copy (issue #851). A live picture only: never a file, a video or a " +
    "deleted one. Only a paired screen.",
  input: z.object({ id: z.string().regex(PICTURE_ID).describe("The picture's media id") }).strict(),
  output: z.object({
    type: z.string().describe("The picture's type, e.g. image/webp"),
    data: z.string().describe("The picture's bytes, base64"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["device"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    callingScreen(ctx);
    // Read org-wide, as media.serve reads the item: a screen reads no record of its own.
    const row = await liveMedia(orgReader(ctx.db), input.id);
    if (!row || row.kind !== "image" || !row.key) throw new NotFoundError("media", input.id);
    if (!ctx.media) throw new OperationError("config", "Media storage is not configured here");
    if (Number(row.bytes) > SCREEN_PICTURE_MAX_BYTES) throw new NotFoundError("media", input.id);
    const object = await ctx.media.get(row.key);
    if (!object) throw new NotFoundError("media", input.id);
    const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return { type: row.type, data: btoa(binary) };
  },
});

export const screenDeviceOperations = [
  screenPairStart,
  screenPairPoll,
  screenPair,
  screenList,
  screenShow,
  screenConfigure,
  screenCurrent,
  screenSelect,
  screenPicture,
] as const;
