// The Rostering tools (stage 45 step 4, ADR 0626). They become operations x.rostering.<tool>, run in
// the sandbox, and reach the host only through ctx.ops. None of them holds a rule: who is on two
// shifts at once (refused), who may take an offer, the cut-off, who is warned about what, who may
// roster and who learns that someone is away are all the host's (the `staffed` behaviour and its
// tool-only `staffing.*` operations, ADRs 0621 to 0625; a duty shift's checklist is the host's
// `checklist.*`). Each operation acts for the staff account
// the host verified as this tool's caller, never for anything in the input; a tool asks, and
// passes on what the host answered.
//
// Who may call which (the spec's "What an AI may do"):
// - the team's tools (`rostering:team`, the team role's; `rostering:roster`, granted to an account
//   with another pack role, such as a coach): reading the roster and one's own offers and time off
//   is open to an assistant acting for them; offering, taking, withdrawing, saying one is away and
//   back are a person's own acts (`humanOnly`), and so are making, changing and turning off one's
//   private calendar feed (whose address is a secret shown once);
// - the rosterers' tools (`rostering:manage`, restricted: admins, and anyone an admin grants it):
//   reading the roster's warnings, qualifications and the uncovered shifts is open to an assistant;
//   putting someone on a shift and saying who is qualified wait for a person (`personApproves`);
//   saying someone else is away, and reading everyone's time off, are a person's (`humanOnly`).
import { defineTool, z } from "@composable-os/sdk";

/** The team's tools: the role's permission, or the same tools granted to another role's account. */
const TEAM_TOOL = {
  permission: ["rostering:team", "rostering:roster"],
  grantLiftsRoleLimits: true,
};
/** The rosterers' tools: restricted (held by admins and by grant only, ADR 0625). */
const MANAGE = "rostering:manage";

/** How someone is counted for pay; a counted shift's is one of the first two. */
const basis = z.enum(["by_time", "by_class", "not_counted"]);
const countedBasis = z.enum(["by_time", "by_class"]);
/** A shift's kind of work (a class type or a duty), by its object and record id. */
const kindRef = z.object({ object: z.string(), id: z.string() }).nullable();
/** A shift, by its object and record id. */
const shiftRef = { object: z.string().min(1).max(81), id: z.string().min(1).max(64) };
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "a local date and time, YYYY-MM-DDTHH:MM");
const localTime = z.string().regex(/^[0-2]\d:[0-5]\d$/, "a time, HH:MM");
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const warning = z.object({
  // The last two only for a shift booked at free times (an appointment, ADR 0763).
  code: z.enum([
    "unavailable",
    "not_qualified",
    "uncovered",
    "certificate",
    "outside_hours",
    "client_busy",
  ]),
  object: z.string(),
  id: z.string(),
  account: z.string().nullable(),
  message: z.string(),
});

const shift = z.object({
  object: z.string().describe("The kind of record: a class (bookings.class) or a duty shift"),
  id: z.string(),
  title: z.string(),
  kind: z.object({ object: z.string(), id: z.string(), name: z.string() }).nullable(),
  startsAt: z.string().describe("ISO 8601, UTC: show it in `zone`"),
  endsAt: z.string().nullable(),
  zone: z.string().nullable(),
  place: z.string().nullable(),
  uncovered: z.boolean().describe("Nobody is on it"),
  noAccount: z.boolean().describe("Its person has no staff account (a visiting staff member)"),
  account: z.string().nullable(),
  name: z.string().nullable().describe("Who is on it"),
  mine: z.boolean().describe("It is the caller's"),
  offer: z
    .object({ id: z.string(), to: z.string().nullable(), from: z.string().nullable() })
    .nullable(),
  warnings: z.array(warning).nullable().describe("For someone who rosters only"),
  checklist: z
    .object({
      name: z.string(),
      state: z
        .enum(["not_started", "in_progress", "done", "missed", "cancelled"])
        .nullable()
        .describe("For its person and whoever rosters only"),
    })
    .nullable()
    .describe("Its checklist, if it has one"),
});

const roster = z.object({
  shifts: z.array(shift),
  zone: z.string(),
  days: z
    .array(z.object({ date: z.string(), hours: z.number() }))
    .describe("Each local date and its hours in the zone (23 or 25 on a clock change)"),
  truncated: z
    .boolean()
    .describe("Cut short: more shifts than one answer holds; ask for fewer days"),
});

const summary = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
});

const offerShape = z.object({
  id: z.string(),
  shift: summary,
  from: z.string().nullable(),
  fromName: z.string().nullable(),
  to: z.string().nullable(),
  state: z.enum(["open", "taken", "withdrawn", "cancelled", "lapsed"]),
  madeAt: z.string(),
  takenBy: z.string().nullable(),
  takenAt: z.string().nullable(),
  closesAt: z.string().nullable(),
});

const awayShape = z.object({
  id: z.string(),
  account: z.string(),
  name: z.string(),
  kind: z.enum(["leave", "regular", "other"]),
  note: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  weekdays: z.array(z.string()),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  fromDate: z.string().nullable(),
  untilDate: z.string().nullable(),
  zone: z.string(),
});

const awayInput = {
  kind: z
    .enum(["leave", "other", "regular"])
    .describe("leave or other: a one-off time; regular: every week"),
  note: z.string().max(500).optional(),
  startsAt: localDateTime.optional().describe("A one-off time's start, local"),
  endsAt: localDateTime.optional().describe("A one-off time's end, local"),
  weekdays: z.array(z.enum(WEEKDAYS)).min(1).max(7).optional().describe("A regular time's days"),
  startTime: localTime.optional(),
  endTime: localTime.optional(),
  fromDate: localDate.optional().describe("A regular time's first date"),
  untilDate: localDate.optional().describe("A regular time's last date; empty: ongoing"),
  zone: z.string().min(1).max(64).optional().describe("IANA zone; the organisation's if left out"),
};

const awayAnswer = z.object({
  id: z.string(),
  shifts: z.array(summary).describe("Your shifts it covers, to offer"),
  count: z.number(),
});

/** The `days` dates from `from`, both ends included: the last one. Calendar dates, no clock. */
function lastOf(from: string, days: number): string {
  return new Date(Date.parse(`${from}T00:00:00Z`) + (days - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * The range a roster is read for: the dates given, or `days` from today when none is. Today is the
 * host's, in the organisation's zone (`staffing.me`), never this clock's UTC date: a business east
 * of UTC is on the next date for the first hours of its day, one west of it the day before in its
 * evening.
 */
async function range(
  input: { from?: string | undefined; to?: string | undefined },
  days: number,
  ctx: { ops: { call(operation: string, input: unknown): Promise<unknown> } },
) {
  const from =
    input.from ?? z.object({ today: localDate }).parse(await ctx.ops.call("staffing.me", {})).today;
  return { from, to: input.to ?? lastOf(from, days) };
}

// --- The team's tools ------------------------------------------------------------------------------

export const week = defineTool({
  description:
    "The roster: every shift from `from` to `to` (local dates, both included, at most 62 days; " +
    "a week from today when left out), classes and duty shifts alike, each with its kind, time, " +
    "place and who is on it (or nobody), and its open offer. Someone who rosters also sees each " +
    "shift's warnings. Shows nothing of a class's bookings or customers.",
  input: z.object({ from: localDate.optional(), to: localDate.optional() }),
  output: roster,
  risk: "read",
  ...TEAM_TOOL,
  // Live (stage 74): read again when a shift of a duty on it changes.
  live: true,
  handler: async (input, ctx) => {
    const week = roster.parse(await ctx.ops.call("staffing.week", await range(input, 7, ctx)));
    const duties = new Set<string>();
    for (const shift of week.shifts) {
      if (shift.object === "rostering.shift" && shift.kind?.object === "rostering.duty") {
        duties.add(shift.kind.id);
      }
    }
    for (const duty of duties) ctx.live.watch("rostering.shift", "duty", duty);
    return week;
  },
});

export const mine = defineTool({
  description:
    "Your own shifts from `from` to `to` (local dates, both included, at most 62 days; four weeks " +
    "from today when left out), each with its time, place and open offer.",
  input: z.object({ from: localDate.optional(), to: localDate.optional() }),
  output: roster,
  risk: "read",
  ...TEAM_TOOL,
  handler: async (input, ctx) =>
    roster.parse(
      await ctx.ops.call("staffing.week", { ...(await range(input, 28, ctx)), mine: true }),
    ),
});

export const offers = defineTool({
  description:
    "Shifts offered that you could take now (you are qualified for the kind of work, free then, " +
    "and it is before the cut-off; `unavailable` says you said you are away then), and your own " +
    "open offers.",
  input: z.object({}),
  output: z.object({
    open: z.array(offerShape.extend({ unavailable: z.boolean() })),
    mine: z.array(offerShape),
  }),
  risk: "read",
  ...TEAM_TOOL,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.offers", {})) as never,
});

export const offer = defineTool({
  description:
    "Offer one of your shifts for someone else to take: to everyone who could take it, or to one " +
    "named person (`to`). It stays yours, in your list and your pay, until someone takes it. " +
    "Offers close at the cut-off before the shift starts. Whoever rosters may offer any shift, " +
    "and one with nobody on it. A person's own act.",
  input: z.object({
    ...shiftRef,
    to: z.string().min(1).max(64).optional().describe("A staff account: offer it to them only"),
  }),
  output: z.object({ offer: offerShape, told: z.number().nullable() }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.offer", input)) as never,
});

export const withdraw = defineTool({
  description: "Withdraw an open offer you made. The shift stays yours. A person's own act.",
  input: z.object({ offer: z.string().min(1).max(64) }),
  output: z.object({ offer: offerShape }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.withdraw", input)) as never,
});

export const take = defineTool({
  description:
    "Take an offered shift: it becomes yours at once and nobody approves it, because you must be " +
    "qualified for it and free then (otherwise it is refused). If you said you are away then, " +
    "confirm with confirmUnavailable. Of several people taking one shift at once, one gets it; " +
    "the others are told who took it. The person who offered it and whoever rosters are told. A " +
    "person's own act.",
  input: z.object({
    offer: z.string().min(1).max(64),
    confirmUnavailable: z.boolean().optional(),
  }),
  output: z.object({ offer: z.string(), shift: summary, warnings: z.array(warning) }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.take", input)) as never,
});

export const away = defineTool({
  description:
    "Say when you cannot work: leave or another one-off time (startsAt and endsAt, local), or a " +
    "regular time off (weekdays with a start and end time, from a date). Nobody approves it. " +
    "Shifts you are already on stay yours: the answer lists them, to offer, and whoever rosters " +
    "is told. Only you and whoever rosters ever see it. A person's own act.",
  input: z.object(awayInput),
  output: awayAnswer,
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  // What someone writes about their leave never reaches the audit log.
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.away", input)) as never,
});

export const back = defineTool({
  description:
    "Remove a time you said you cannot work (you are back, or it was wrong). Whoever rosters may " +
    "remove anyone's. A person's own act.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: z.object({ id: z.string() }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.back", input)) as never,
});

export const myAway = defineTool({
  description:
    "The times you said you cannot work, from `from` (today when left out) to `to`, with your " +
    "notes (shown to you only: an assistant reading them gets no notes).",
  input: z.object({ from: localDate.optional(), to: localDate.optional() }),
  output: z.object({ items: z.array(awayShape) }),
  risk: "read",
  ...TEAM_TOOL,
  handler: async (input, ctx) => {
    // Your own: the account is the host-verified caller, never one the input names.
    const caller = ctx.caller;
    if (caller?.kind !== "staff") return { items: [] };
    return (await ctx.ops.call("staffing.awayList", { ...input, account: caller.userId })) as never;
  },
});

export const me = defineTool({
  description:
    "Who you are on the roster and what you may do here: your name, whether you roster others, " +
    "whether you handle pay, the organisation's zone and today's date there, and how long before " +
    "a shift offers close.",
  input: z.object({}),
  output: z.object({
    account: z.string(),
    name: z.string(),
    rosters: z.boolean(),
    pays: z.boolean(),
    zone: z.string(),
    today: z.string(),
    cutoffMinutes: z.number(),
    uncoveredDays: z.number(),
  }),
  risk: "read",
  ...TEAM_TOOL,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.me", {})) as never,
});

// --- My hours (the owner's decision of 2026-11-24, ADR 0627's amendment) ------------------------
// Everyone counted for pay may see their own totals for a pay period: hours and shifts, never money.
// A person's own read at the screen (`humanOnly`): an assistant never reads anyone's pay, its own
// person's included. The host answers for the verified caller only, never an account in the input.

const myPeriod = z.object({
  start: z.string(),
  end: z.string(),
  zone: z.string(),
  state: z.enum(["open", "locked"]),
  ended: z.boolean(),
  version: z.number().nullable(),
});

export const myPayPeriods = defineTool({
  description:
    "The pay periods you can look up your own hours for: the current one and the twelve before " +
    "it, each with its dates and whether it is open or locked. A person's own read.",
  input: z.object({ count: z.number().int().min(1).max(12).optional() }),
  output: z.object({
    set: z.boolean().describe("False until the date a period starts is set: nothing is totalled"),
    periods: z.array(myPeriod),
  }),
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.myPay.periods", input)) as never,
});

export const myPay = defineTool({
  description:
    "Your own hours for a pay period (the current one when start is left out): how you are " +
    "counted, your shifts and hours per kind of work, and each of your shifts with its minutes " +
    "and whether it was marked not worked. Exactly what payroll is given for you: a locked " +
    "period's locked figures, or a preview of an open one, which may still change. Nothing " +
    "about anyone else. A person's own read.",
  input: z.object({ start: localDate.optional() }),
  output: z.object({
    period: z.object({
      start: z.string(),
      end: z.string(),
      zone: z.string(),
      ended: z.boolean(),
      locked: z.boolean(),
      preview: z.boolean(),
      version: z.number().nullable(),
    }),
    counted: z
      .boolean()
      .describe("False: you are not counted for pay then, and there are no figures"),
    basis,
    totals: z.array(
      z.object({
        basis: countedBasis,
        kind: kindRef,
        kindName: z.string(),
        shifts: z.number(),
        minutes: z.number(),
        hours: z.string(),
        notWorked: z.number(),
        flagged: z.number(),
      }),
    ),
    lines: z.array(
      z.object({
        object: z.string(),
        id: z.string(),
        title: z.string(),
        kindName: z.string(),
        basis: countedBasis,
        place: z.string().nullable(),
        localDate: z.string(),
        localStart: z.string(),
        localEnd: z.string(),
        shiftMinutes: z.number(),
        beforeMinutes: z.number(),
        afterMinutes: z.number(),
        countedMinutes: z.number(),
        notWorked: z.boolean(),
        listTaken: z.boolean().nullable(),
        flagged: z.boolean(),
        clockChange: z.string().nullable(),
      }),
    ),
    minutes: z.number().nullable(),
    hours: z.string().nullable(),
  }),
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.myPay", input)) as never,
});

// --- My calendar (the feed, ADR 0628) ------------------------------------------------------------

const feedState = z.object({
  active: z
    .boolean()
    .describe("Whether you have a calendar feed (its address is never shown again)"),
  createdAt: z.string().nullable(),
});

export const feed = defineTool({
  description:
    "Whether you have a private calendar feed of your own shifts (for your phone's calendar), " +
    "and when its address was made. The address itself is shown only once, by feedRotate.",
  input: z.object({}),
  output: feedState,
  risk: "read",
  ...TEAM_TOOL,
  handler: async (_input, ctx) => feedState.parse(await ctx.ops.call("staffing.feed.status", {})),
});

export const feedRotate = defineTool({
  description:
    "A new private address for your calendar feed: your own shifts, from two weeks back to four " +
    "months ahead, for a calendar app to subscribe to. Any old address stops working at once. " +
    "Shown this once: anyone with it sees your shifts, so do not share it. A person's own act.",
  input: z.object({}),
  output: z.object({
    path: z
      .string()
      .describe(
        "The address on this host: put its origin before it (https://, or webcal:// to open it in a calendar app)",
      ),
    createdAt: z.string(),
  }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  // The address is a secret: never in the audit log or a stored reply.
  redactResult: ["path"],
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.feed.rotate", {})) as never,
});

export const feedRevoke = defineTool({
  description:
    "Turn your calendar feed off: its address stops working (a calendar app keeps the shifts it " +
    "last fetched and gets no more). An admin may turn off anyone's (account). A person's own act.",
  input: z.object({
    account: z.string().min(1).max(64).optional().describe("Someone else's: an admin only"),
  }),
  output: z.object({ account: z.string(), revoked: z.boolean() }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.feed.revoke", input)) as never,
});

// --- The rosterers' tools --------------------------------------------------------------------------

export const assign = defineTool({
  description:
    "Put a member of staff on a shift (a class or a duty shift), or nobody (account null). Made " +
    "with its warnings (away, not qualified, nobody on it), which `check` shows first; refused " +
    "if they are on another shift then. A shift of a weekly pattern keeps it as its own. The " +
    "people on and off it are told; its open offer is cancelled. Whoever rosters; an assistant " +
    "may ask, and a person applies it.",
  input: z.object({
    ...shiftRef,
    account: z.string().min(1).max(64).nullable(),
  }),
  output: z.object({ shift: summary, warnings: z.array(warning) }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.assign", input)) as never,
});

/** The shift putting someone on another would clash with (refused), if any. */
const clash = z
  .object({
    object: z.string(),
    id: z.string(),
    title: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
  })
  .nullable();

export const check = defineTool({
  description:
    "What putting someone (account; null for nobody; left out for the shift as it is) on a " +
    "shift would be made with: its warnings (away, not qualified, nobody on it) and the other " +
    "shift it would clash with (refused). Changes nothing. Whoever rosters.",
  input: z.object({
    ...shiftRef,
    account: z.string().min(1).max(64).nullable().optional(),
  }),
  output: z.object({
    warnings: z.array(warning),
    clash,
  }),
  risk: "read",
  permission: MANAGE,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.check", input)) as never,
});

const candidate = z.object({
  account: z.string(),
  name: z.string(),
  eligible: z.boolean().describe("Qualified, free and available: could take it"),
  noProfile: z
    .boolean()
    .describe("The shift cannot name them (whoever takes a class needs a profile)"),
  warnings: z.array(warning),
  clash,
});

export const candidates = defineTool({
  description:
    "Who could be put on a shift: every member of staff with what putting them on it would be " +
    "made with (warnings, or the shift it would clash with), the eligible first; who is on it; " +
    "and, for a shift of a weekly pattern, the pattern's person and whether it keeps its own. " +
    "Whoever rosters.",
  input: z.object(shiftRef),
  output: z.object({
    current: z.object({ account: z.string().nullable(), name: z.string().nullable() }),
    pattern: z
      .object({ account: z.string().nullable(), name: z.string().nullable(), own: z.boolean() })
      .nullable(),
    people: z.array(candidate),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: MANAGE,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.candidates", input)) as never,
});

export const follow = defineTool({
  description:
    "Put a shift of a weekly pattern back to its pattern's person: it drops its own person and " +
    "follows the pattern again. Refused for a one-off shift, and if the pattern's person is on " +
    "another shift then. Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object(shiftRef),
  output: z.object({ object: z.string(), id: z.string(), warnings: z.array(warning) }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.follow", input)) as never,
});

export const people = defineTool({
  description:
    "The active members of staff and every kind of work a shift can be of (class types, duties), " +
    "to say who may do which. Names only. Whoever rosters.",
  input: z.object({}),
  output: z.object({
    people: z.array(z.object({ account: z.string(), name: z.string() })),
    kinds: z.array(
      z.object({ object: z.string(), objectLabel: z.string(), id: z.string(), name: z.string() }),
    ),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: MANAGE,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.people", {})) as never,
});

const patternShape = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  objectLabel: z.string(),
  kind: z.object({ object: z.string(), id: z.string(), name: z.string() }).nullable(),
  weekdays: z.array(z.string()),
  time: z.string().nullable(),
  length: z.number().nullable(),
  firstDate: z.string().nullable(),
  lastDate: z.string().nullable(),
  zone: z.string(),
  account: z.string().nullable(),
  name: z.string().nullable(),
  noAccount: z.boolean(),
});

export const patterns = defineTool({
  description:
    "The regular week: every class series and duty series that has not ended, with its days, " +
    "time, length, dates and its regular person (or nobody). Whoever rosters.",
  input: z.object({}),
  output: z.object({ patterns: z.array(patternShape), truncated: z.boolean() }),
  risk: "read",
  permission: MANAGE,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.patterns", {})) as never,
});

export const setPattern = defineTool({
  description:
    "Change a regular pattern's person (a class series' staff member, a duty series' person), or nobody " +
    "(account null), from a date (today when left out): its shifts from then follow, except " +
    "those that keep their own person. Refused whole if it would put them on two shifts at once " +
    "on any date, naming the dates. Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({
    object: z.string().min(1).max(81).describe("bookings.series or rostering.dutyseries"),
    id: z.string().min(1).max(64),
    account: z.string().min(1).max(64).nullable(),
    from: localDate.optional(),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    account: z.string().nullable(),
    from: z.string(),
  }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.setPattern", input)) as never,
});

export const planCheck = defineTool({
  description:
    "Before an import makes patterns or shifts: for each plan (a weekly pattern, or one dated " +
    "shift, with its person), the dates it would make, the dates it would clash with a shift " +
    "they are on or an earlier plan (title and start; `ended` when both are over), the dates " +
    "they said they are away and whether they are not qualified. Changes nothing. Whoever " +
    "rosters, a person only (it reads people's time off).",
  input: z.object({
    plans: z
      .array(
        z.object({
          key: z.string().max(80).optional(),
          kind: z
            .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) })
            .nullable()
            .optional(),
          account: z.string().min(1).max(64).nullable(),
          weekdays: z.array(z.enum(WEEKDAYS)).min(1).max(7).optional(),
          date: localDate.optional(),
          time: localTime,
          length: z.number().int().min(1).max(1440),
          firstDate: localDate.optional(),
          lastDate: localDate.optional(),
          zone: z.string().min(1).max(64).optional(),
        }),
      )
      .min(1)
      .max(1000),
    horizonDays: z.number().int().min(1).max(366).optional(),
  }),
  output: z.object({
    plans: z.array(
      z.object({
        key: z.string().nullable(),
        dates: z.number(),
        clashes: z.array(
          z.object({
            date: z.string(),
            startsAt: z.string(),
            other: z.object({ title: z.string(), startsAt: z.string(), endsAt: z.string() }),
            ended: z.boolean(),
          }),
        ),
        away: z.array(z.string()),
        notQualified: z.boolean(),
        first: z.object({ date: z.string(), startsAt: z.string(), endsAt: z.string() }).nullable(),
      }),
    ),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.planCheck", input)) as never,
});

export const qualify = defineTool({
  description:
    "Say whether a member of staff may do a kind of work (a class type, a duty): qualified people " +
    "may take an offered shift of it without anybody approving, and putting someone else on it " +
    "is warned about. Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({
    account: z.string().min(1).max(64),
    kind: z.object({
      object: z.string().min(1).max(81).describe("bookings.classtype or rostering.duty"),
      id: z.string().min(1).max(64),
    }),
    qualified: z.boolean().default(true),
  }),
  output: z.object({
    account: z.string(),
    kind: z.object({ object: z.string(), id: z.string() }),
    qualified: z.boolean(),
    changed: z.boolean(),
  }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.qualify", input)) as never,
});

export const qualifications = defineTool({
  description:
    "Who may do which kind of work: everyone's, or one person's (account), or one kind of " +
    "work's (kindObject). Whoever rosters.",
  input: z.object({
    account: z.string().min(1).max(64).optional(),
    kindObject: z.string().min(1).max(81).optional(),
  }),
  output: z.object({
    items: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        kind: z.object({ object: z.string(), id: z.string(), name: z.string() }),
        setBy: z.string(),
        setAt: z.string(),
      }),
    ),
  }),
  risk: "read",
  permission: MANAGE,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.qualifications", input)) as never,
});

export const awayFor = defineTool({
  description:
    "Say when someone else cannot work (their leave, a regular time off), as they would " +
    "themselves. Their shifts stay theirs, with a warning; the answer lists them. Whoever " +
    "rosters, a person only.",
  input: z.object({ account: z.string().min(1).max(64), ...awayInput }),
  output: awayAnswer,
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.away", input)) as never,
});

export const awayList = defineTool({
  description:
    "Everyone's times they cannot work (or one person's, account), with their notes, from `from` " +
    "(today when left out) to `to`. Whoever rosters, a person only: never read by an assistant.",
  input: z.object({
    account: z.string().min(1).max(64).optional(),
    from: localDate.optional(),
    to: localDate.optional(),
  }),
  output: z.object({ items: z.array(awayShape) }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.awayList", input)) as never,
});

export const uncovered = defineTool({
  description:
    "Shifts with nobody on them from now for `days` days (the uncovered window, a setting, when " +
    "left out; at most 62), and whether each is offered. Whoever rosters.",
  input: z.object({ days: z.number().int().min(1).max(62).optional() }),
  output: z.object({ items: z.array(summary.extend({ offered: z.boolean() })) }),
  risk: "read",
  permission: MANAGE,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.uncovered", input)) as never,
});

export const markNotWorked = defineTool({
  description:
    "Mark a shift that has started as not worked, with why (nobody ran the class, they did not " +
    "come in), so it counts for nothing in its pay period; notWorked false clears the mark. A " +
    "shift in a locked pay period is refused until the period is reopened. Whoever rosters; an " +
    "assistant may ask, and a person applies it.",
  input: z.object({
    ...shiftRef,
    notWorked: z.boolean().default(true),
    reason: z.string().trim().min(1).max(500).optional(),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    notWorked: z.boolean(),
    changed: z.boolean(),
  }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  // Why someone did not work a shift is theirs: kept with the mark, not in the audit log.
  redact: ["reason"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.markNotWorked", input)) as never,
});

// --- Pay (restricted, a person only: never an assistant, whatever is granted) ---------------------

/** Pay: restricted (held by admins and by grant only, ADR 0625), and every tool `humanOnly`. */
const PAY = "rostering:pay";
export const payBasis = defineTool({
  description:
    "Say how a member of staff is counted for pay from a date on (today when left out): " +
    "by_time (their hours), by_class (their classes and shifts) or not_counted (salaried, the " +
    "default). No rates are kept: payroll applies them. Whoever handles pay, a person only.",
  input: z.object({ account: z.string().min(1).max(64), basis, from: localDate.optional() }),
  output: z.object({ account: z.string(), from: z.string(), changed: z.boolean() }),
  risk: "write",
  permission: PAY,
  humanOnly: true,
  // How someone is counted is pay: the audit log says whose and from when, not how.
  redact: ["basis"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payBasis", input)) as never,
});

export const payBases = defineTool({
  description:
    "Who is counted for pay and how (by time, by class, not counted), today and from which " +
    "dates; with everyone, every member of staff. Whoever handles pay, a person only.",
  input: z.object({
    account: z.string().min(1).max(64).optional(),
    everyone: z
      .boolean()
      .optional()
      .describe("Also every active member of staff with no basis set yet (not counted)"),
  }),
  output: z.object({
    today: z.string(),
    items: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        basis,
        history: z.array(
          z.object({ from: z.string(), basis, setBy: z.string(), setAt: z.string() }),
        ),
      }),
    ),
    truncated: z.boolean().describe("Cut short: ask for one person's (account)"),
  }),
  risk: "read",
  permission: PAY,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payBases", input)) as never,
});

const version = z.object({
  id: z.string(),
  version: z.number(),
  state: z.enum(["locked", "reopened"]),
  lockedBy: z.string(),
  lockedByName: z.string(),
  lockedAt: z.string(),
  reopenedBy: z.string().nullable(),
  reopenedAt: z.string().nullable(),
  reopenReason: z.string().nullable(),
});

export const periods = defineTool({
  description:
    "The pay periods (the pay period setting: fortnightly by default): the current one and the " +
    "`count` before it, each open or locked, with its versions. Whoever handles pay, a person only.",
  input: z.object({ count: z.number().int().min(1).max(60).optional() }),
  output: z.object({
    setting: z.object({
      period: z.enum(["weekly", "fortnightly", "monthly"]),
      start: z.string().nullable(),
      day: z.number(),
      zone: z.string(),
    }),
    set: z.boolean().describe("False until the date a period starts is set: nothing is totalled"),
    periods: z.array(
      z.object({
        start: z.string(),
        end: z.string(),
        zone: z.string(),
        state: z.enum(["open", "locked"]),
        ended: z.boolean(),
        versions: z.array(version),
      }),
    ),
  }),
  risk: "read",
  permission: PAY,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payPeriod.list", input)) as never,
});

export const periodTotals = defineTool({
  description:
    "One pay period's totals: per counted person and kind of work, the shifts and the hours " +
    "(whole minutes, and hours to two places), and one line per shift with its evidence (its " +
    "class list taken, by whom, flagged for review when not by its person). A locked period's " +
    "are its locked lines; an open one's are a preview from the roster as it stands. Whoever " +
    "handles pay, a person only.",
  input: z.object({ start: localDate, version: z.number().int().min(1).optional() }),
  output: z.object({
    period: z.object({
      start: z.string(),
      end: z.string(),
      zone: z.string(),
      locked: z.boolean(),
      preview: z.boolean(),
      version: version.nullable(),
    }),
    totals: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        email: z.string(),
        basis: countedBasis,
        kind: kindRef,
        kindName: z.string(),
        shifts: z.number(),
        minutes: z.number(),
        hours: z.string(),
        notWorked: z.number(),
        flagged: z.number(),
      }),
    ),
    lines: z.array(
      z.object({
        account: z.string(),
        name: z.string(),
        email: z.string(),
        basis: countedBasis,
        object: z.string(),
        id: z.string(),
        kind: kindRef,
        kindName: z.string(),
        title: z.string(),
        place: z.string().nullable(),
        localDate: z.string(),
        localStart: z.string(),
        localEnd: z.string(),
        shiftMinutes: z.number(),
        beforeMinutes: z.number(),
        afterMinutes: z.number(),
        countedMinutes: z.number(),
        counted: z.boolean(),
        notWorkedReason: z.string().nullable(),
        listTaken: z.boolean().nullable(),
        markedBy: z.string().nullable(),
        flagged: z.boolean(),
      }),
    ),
    minutes: z.number(),
    hours: z.string(),
  }),
  risk: "read",
  permission: PAY,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payPeriod.totals", input)) as never,
});

export const lock = defineTool({
  description:
    "Lock a pay period that has ended: its totals are written from the roster as it stands and " +
    "never change; shifts inside it can no longer be changed until it is reopened. Correct the " +
    "roster first (reassign, mark not worked). Whoever handles pay, a person only.",
  input: z.object({ start: localDate }),
  output: z.object({ id: z.string(), start: z.string(), end: z.string(), version: z.number() }),
  risk: "write",
  permission: PAY,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payPeriod.lock", input)) as never,
});

export const reopen = defineTool({
  description:
    "Reopen a locked pay period, saying why, to correct its shifts; its locked version is kept. " +
    "Lock it again for a new version. Whoever handles pay, a person only.",
  input: z.object({ start: localDate, reason: z.string().trim().min(1).max(500) }),
  output: z.object({ id: z.string(), start: z.string(), version: z.number() }),
  risk: "write",
  permission: PAY,
  humanOnly: true,
  redact: ["reason"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payPeriod.reopen", input)) as never,
});

export const exportPeriod = defineTool({
  description:
    "A pay period as a CSV file for payroll: a summary row per person and kind of work (shifts, " +
    "hours as a decimal and in minutes), then a row per shift. From its locked version, or a " +
    "preview of an open period, marked as such. No rates and no money. Whoever handles pay, a " +
    "person only.",
  input: z.object({ start: localDate, version: z.number().int().min(1).optional() }),
  output: z.object({
    filename: z.string(),
    contentType: z.literal("text/csv"),
    csv: z.string(),
    locked: z.boolean(),
    version: z.number().nullable(),
  }),
  risk: "read",
  permission: PAY,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.payPeriod.export", input)) as never,
});

// --- Checklists (stage 45 step 4b, ADR 0650) -------------------------------------------------------
// A duty may carry a checklist its shift's person ticks off. Every checklist tool is a person's own,
// at the screen (`humanOnly`): a tick says a person did the step, and how a checklist went is read
// only by its person and whoever rosters, never by an assistant. The host decides whose it is to
// tick (the shift's person, or whoever rosters, for them, with why) and whether it may be ticked
// now; these tools ask and pass on what it answers.

const checklistTick = z.object({
  id: z.string(),
  state: z.enum(["done", "not_done", "cleared"]),
  done: z.boolean(),
  why: z.string().nullable(),
  note: z.string().nullable(),
  onBehalfWhy: z.string().nullable(),
  withheld: z.boolean().describe("Has words only its author and whoever rosters read"),
  by: z.string(),
  byName: z.string(),
  for: z.string(),
  forName: z.string(),
  onBehalf: z.boolean(),
  at: z.string(),
  label: z.string().describe('"Ticked by X", or "Ticked by X for Y"'),
});

const checklistRun = z.object({
  id: z.string(),
  object: z.string(),
  record: z.string(),
  template: z.object({ id: z.string(), name: z.string(), version: z.number() }),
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
      position: z.number(),
      text: z.string(),
      required: z.boolean(),
      asksNote: z.boolean(),
      tick: checklistTick.nullable().describe("The latest tick"),
      history: z
        .array(checklistTick)
        .describe("Earlier ticks, the latest 20: all for whoever rosters, your own otherwise"),
      historyTruncated: z.boolean(),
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

export const checklist = defineTool({
  description:
    "A shift's checklist and how it is going: each step, its tick (who ticked it, and for whom), " +
    "what was missed, and corrections; before it opens, its steps. Its person and whoever " +
    "rosters only; `canTick` says whether you may tick it now. A person's own read.",
  input: z.object(shiftRef),
  output: z.object({
    template: z.object({ id: z.string(), name: z.string() }).nullable(),
    run: checklistRun.nullable(),
    preview: z
      .array(z.object({ text: z.string(), required: z.boolean(), asksNote: z.boolean() }))
      .nullable(),
    opens: z.string().nullable(),
    closes: z.string().nullable(),
    tickUntil: z.string().nullable(),
    canTick: z.boolean(),
    onBehalf: z.boolean(),
    forName: z.string().nullable(),
    you: z.string(),
    youRoster: z.boolean(),
  }),
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("checklist.forRecord", input)) as never,
});

export const tick = defineTool({
  description:
    "Tick one step of your shift's checklist: done (with a note where the step asks for one), " +
    "not done (with why), or clear your tick. Every tick is kept; the latest counts, and only " +
    "whoever rosters changes a tick someone else made. From when the shift starts until 2 hours " +
    "after it ends. Whoever rosters may tick someone's for them, saying why (forWhy): it is kept " +
    "as ticked by them for that person. A person's own act.",
  input: z.object({
    ...shiftRef,
    step: z.number().int().min(0).max(49),
    state: z.enum(["done", "not_done", "clear"]),
    note: z.string().trim().max(1000).optional(),
    why: z.string().trim().max(500).optional(),
    forWhy: z.string().trim().max(500).optional(),
  }),
  output: z.object({
    run: z.string(),
    step: z.number(),
    state: z.enum(["done", "not_done", "clear"]),
    ticked: z.number(),
    of: z.number(),
  }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  // What someone writes on a step, why it was not done, why it was ticked for them, and how it
  // went: never in the audit log.
  redact: ["note", "why", "forWhy", "state"],
  handler: async (input, ctx) => (await ctx.ops.call("checklist.tick", input)) as never,
});

export const checklistDone = defineTool({
  description:
    "Mark your shift's checklist done, once every required step is ticked. Done is final: it " +
    "never changes again. Whoever rosters may mark someone's done for them, saying why. A " +
    "person's own act.",
  input: z.object({ ...shiftRef, forWhy: z.string().trim().max(500).optional() }),
  output: z.object({ run: z.string(), state: z.literal("done") }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["forWhy"],
  handler: async (input, ctx) => (await ctx.ops.call("checklist.complete", input)) as never,
});

export const checklistRuns = defineTool({
  description:
    "How checklists went, by checklist and date: every run from `from` to `to` (local dates, at " +
    "most 62 days), with its shift, its person, whether it is open, done, missed or cancelled, " +
    "the steps ticked, those missed, and ticks made for the person by someone else. Whoever " +
    "rosters, a person only.",
  input: z.object({
    from: localDate,
    to: localDate,
    template: z.string().min(1).max(64).optional(),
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
        steps: z.number(),
        ticked: z.number(),
        onBehalf: z.number(),
        missed: z.array(z.string()),
        corrections: z.number(),
      }),
    ),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("checklist.runs", input)) as never,
});

export const checklistCorrect = defineTool({
  description:
    "Add a correction beside a closed checklist (done, missed or cancelled): a note kept with " +
    "it, never a change to its ticks. Whoever rosters, a person only.",
  input: z.object({ run: z.string().min(1).max(64), text: z.string().trim().min(1).max(1000) }),
  output: z.object({ id: z.string(), run: z.string() }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["text"],
  handler: async (input, ctx) => (await ctx.ops.call("checklist.correct", input)) as never,
});

// --- Time worked (stage 58 step 5, ADRs 0850 and 0851) ---------------------------------------------
// Staff record the time they actually work: started and finished with the host's clock, or
// entered afterwards, against one of their own shifts, a job (a record that declares `workedOn`)
// or nothing (other work). Whoever rosters approves what differs from the roster; entries that
// match their shift within the tolerance are approved by the host. Every time tool, reads
// included, is a person's own at the screen (`humanOnly`): an assistant or MCP never records,
// reads or decides anyone's time, its own person's included (the host refuses it whatever is
// granted). Recording works once the business switches it on (`recordsTime`, below). The host
// decides everything: what an entry may be against, overlaps, the match, who may approve.

/** A record time is against: one of the caller's shifts, or a job (a `workedOn` record). */
const againstRef = z.object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) });
const breakMinutes = z.number().int().min(0).max(600);
const entryNote = z.string().max(500);
/** Why an approver did something: seen by the person and whoever approves, never logged. */
const decisionWhy = z.string().trim().min(1).max(200);

const timeEntry = z.object({
  id: z.string(),
  account: z.string(),
  state: z.enum(["open", "waiting", "approved", "rejected"]),
  how: z.enum(["clocked", "entered", "by_approver"]),
  startsAt: z.string().describe("ISO 8601, UTC: show it in `zone`"),
  endsAt: z.string().nullable().describe("Null while it is open"),
  breakMinutes: z.number(),
  minutes: z.number().nullable().describe("Whole minutes worked less the break"),
  zone: z.string(),
  localDate: z.string(),
  against: z
    .object({ object: z.string(), id: z.string(), title: z.string(), shift: z.boolean() })
    .nullable()
    .describe("A shift, a job, or null for other work"),
  finishMissing: z.boolean().describe("Left open too long: enter the time it finished"),
  note: z.string().nullable(),
  rejectedWhy: z.string().nullable(),
  approval: z
    .object({ by: z.enum(["host", "approver"]), at: z.string() })
    .nullable()
    .describe("host: it matched its shift within the tolerance"),
  recorded: z
    .object({ startsAt: z.string(), endsAt: z.string(), breakMinutes: z.number() })
    .nullable()
    .describe("The times as recorded, when an approver approved it changed"),
  reopenedWhy: z.string().nullable(),
});

const entryAnswer = z.object({ id: z.string(), entry: timeEntry });

const proposal = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
});

/** One entry beside the roster, or a shift with nothing recorded. */
const difference = z.object({
  account: z.string(),
  name: z.string(),
  shift: proposal.nullable().describe("The shift as rostered, or null for time with no shift"),
  startMinutes: z
    .number()
    .nullable()
    .describe("Whole minutes it started after the shift (negative: before)"),
  finishMinutes: z
    .number()
    .nullable()
    .describe("Whole minutes it finished after the shift (negative: before)"),
  matches: z.boolean().describe("Within the tolerance at both ends"),
  notRecorded: z.boolean().describe("A past shift of someone counted by time with no entry"),
  unrostered: z.boolean().describe("An entry with no shift: a job or other work"),
  long: z.boolean().describe("An entry over 12 hours"),
});

export const clockIn = defineTool({
  description:
    "Start recording the time you work, now: the host's clock, never a time sent with the " +
    "request. against: one of your own shifts, a job, or null for other work; left out, your own " +
    "shift under way or starting within the hour is proposed (`proposed` says so, to offer 'not " +
    "this shift'). One open entry at a time. key: an idempotency key, so a start retried on a " +
    "weak connection makes one entry. A person's own act.",
  input: z.object({
    against: againstRef.nullable().optional(),
    key: z
      .string()
      .regex(/^[A-Za-z0-9._:-]{16,128}$/, "16 to 128 letters, digits and . _ : -")
      .optional(),
    note: entryNote.optional(),
  }),
  output: entryAnswer.extend({ proposed: z.boolean(), replayed: z.boolean() }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.clockIn", input)) as never,
});

export const clockOut = defineTool({
  description:
    "Finish the entry you started, now (the host's clock), with the unpaid break minutes you " +
    "took. Approved at once when it matches your shift within the tolerance; otherwise it waits " +
    "for whoever approves time. When its finish is missing (you forgot), enter the time you " +
    "finished with editTime instead. A person's own act.",
  input: z.object({ breakMinutes: breakMinutes.optional(), note: entryNote.optional() }),
  output: entryAnswer,
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.clockOut", input)) as never,
});

export const enterTime = defineTool({
  description:
    "Enter time you worked afterwards (you forgot, or had no signal): startsAt and endsAt, local " +
    "date-times (the organisation's zone unless zone says), the unpaid break minutes, and what " +
    "it was against (one of your own shifts, a job, or null for other work). Up to the setting's " +
    "days back, never in a locked pay period, never over another of your entries. Approved at " +
    "once when it matches your shift within the tolerance; otherwise it waits. A person's own act.",
  input: z.object({
    startsAt: localDateTime,
    endsAt: localDateTime,
    zone: z.string().min(1).max(64).optional(),
    breakMinutes: breakMinutes.optional(),
    against: againstRef.nullable().optional(),
    note: entryNote.optional(),
  }),
  output: entryAnswer,
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.enter", input)) as never,
});

export const editTime = defineTool({
  description:
    "Correct one of your own entries before it is approved (open, waiting or sent back): what it " +
    "was against (null: other work), the break minutes, the note, and for a finished entry its " +
    "startsAt and endsAt (local date-times). For an entry whose finish is missing, endsAt enters " +
    "the time you finished. One sent back waits again once corrected (or is approved when it now " +
    "matches its shift). A person's own act.",
  input: z.object({
    id: z.string().min(1).max(64),
    startsAt: localDateTime.optional(),
    endsAt: localDateTime.optional(),
    zone: z.string().min(1).max(64).optional(),
    breakMinutes: breakMinutes.optional(),
    against: againstRef.nullable().optional(),
    note: entryNote.nullable().optional(),
  }),
  output: entryAnswer,
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.edit", input)) as never,
});

export const withdrawTime = defineTool({
  description:
    "Withdraw one of your own entries before it is approved (waiting, or open with its finish " +
    "missing): it is removed. One an approver sent back or reopened is corrected instead. Never " +
    "in a locked pay period. A person's own act.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: z.object({ id: z.string() }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.withdraw", input)) as never,
});

export const myTime = defineTool({
  description:
    "Your own time: the entry you have open, the shift a start would propose now, and your " +
    "entries from `from` to `to` (local dates of their start; the last 14 days when left out, at " +
    "most 62), each with its state, whether the host or an approver approved it, and why one was " +
    "sent back. Yours only. A person's own read.",
  input: z.object({ from: localDate.optional(), to: localDate.optional() }),
  output: z.object({
    open: timeEntry.nullable(),
    proposed: proposal.nullable(),
    items: z.array(timeEntry),
  }),
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.mine", input)) as never,
});

export const timeWaiting = defineTool({
  description:
    "Time entries waiting for approval, dated from `from` to `to` (local dates; the last 62 days " +
    "when left out, at most 62), everyone's or one person's (account), each beside its shift: " +
    "minutes started and finished early or late and whether that is within the tolerance, " +
    "unrostered (a job, other work), over 12 hours. Whoever approves time, a person only.",
  input: z.object({
    from: localDate.optional(),
    to: localDate.optional(),
    account: z.string().min(1).max(64).optional(),
  }),
  output: z.object({
    from: z.string(),
    to: z.string(),
    tolerance: z.number().describe("Minutes either way that still match the shift"),
    items: z.array(difference.extend({ entry: timeEntry.nullable() })),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  auditReads: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.waiting", input)) as never,
});

export const differences = defineTool({
  description:
    "The roster beside what was recorded, from `from` to `to` (local dates, at most 62 days), " +
    "everyone's or one person's (account): each entry's minutes early or late against its " +
    "shift, unrostered entries, entries over 12 hours, and each past shift of someone counted by " +
    "time with nothing recorded (not recorded). Nothing about why. Whoever approves time, a " +
    "person only.",
  input: z.object({
    from: localDate,
    to: localDate,
    account: z.string().min(1).max(64).optional(),
  }),
  output: z.object({
    from: z.string(),
    to: z.string(),
    tolerance: z.number(),
    items: z.array(
      difference.extend({
        entry: timeEntry.omit({ note: true, rejectedWhy: true, reopenedWhy: true }).nullable(),
      }),
    ),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  auditReads: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.differences", input)) as never,
});

export const approveTime = defineTool({
  description:
    "Approve time entries that wait (ids, up to 100), as they are or, for those in `changes`, " +
    "changed: startsAt and endsAt (local date-times) and the break minutes; the times as " +
    "recorded are kept beside. All or none. Never your own entries. The person is told when " +
    "their time was approved changed. Whoever approves time, a person only.",
  input: z.object({
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
    changes: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          startsAt: localDateTime.optional(),
          endsAt: localDateTime.optional(),
          zone: z.string().min(1).max(64).optional(),
          breakMinutes: breakMinutes.optional(),
        }),
      )
      .max(100)
      .optional(),
  }),
  output: z.object({ approved: z.array(timeEntry) }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  // Changed times are the person's pay: never in the audit log.
  redact: ["changes"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.approve", input)) as never,
});

export const rejectTime = defineTool({
  description:
    "Send back a time entry that waits, saying why (seen by the person and whoever approves " +
    "time). They are told, correct it, and it waits again. Never your own entries. Whoever " +
    "approves time, a person only.",
  input: z.object({ id: z.string().min(1).max(64), why: decisionWhy }),
  output: z.object({ entry: timeEntry }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["why"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.reject", input)) as never,
});

export const reopenTime = defineTool({
  description:
    "Reopen an approved time entry, saying why, while its pay period is open: it waits again. " +
    "Never your own entries. Whoever approves time, a person only.",
  input: z.object({ id: z.string().min(1).max(64), why: decisionWhy }),
  output: z.object({ entry: timeEntry }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["why"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.reopen", input)) as never,
});

export const enterTimeFor = defineTool({
  description:
    "Enter time someone else worked (they forgot, or have no phone), saying why: account, " +
    "startsAt and endsAt (local date-times), the unpaid break minutes and what it was against " +
    "(one of their shifts, a job, or null for other work). It waits, never approved on a match; " +
    "you may approve it (it is not your own time). Whoever approves time, a person only.",
  input: z.object({
    account: z.string().min(1).max(64),
    startsAt: localDateTime,
    endsAt: localDateTime,
    zone: z.string().min(1).max(64).optional(),
    breakMinutes: breakMinutes.optional(),
    against: againstRef.nullable().optional(),
    note: entryNote.optional(),
    why: decisionWhy,
  }),
  output: entryAnswer,
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["note", "why"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.time.enterFor", input)) as never,
});

// --- Leave (stage 58 step 5, ADR 0853) -------------------------------------------------------------
// Leave is time off of a type the business sets, asked for and approved; saying when one cannot
// work (`away`) stays as it is and is approved by nobody. Every leave tool but the list of types
// is a person's own at the screen (`humanOnly`): a leave note may say why (a medical reason), so
// no assistant asks for, decides or reads anyone's leave or balance. Approval, the balance, being
// away and the shifts it takes someone off are all the host's. Amounts are whole numbers in the
// type's unit: minutes for an hours type, hundredths of a day for a days type.

const leaveUnit = z.enum(["hours", "days"]);

const leaveType = z.object({
  id: z.string(),
  name: z.string(),
  unit: leaveUnit,
  keepsBalance: z.boolean(),
  belowZero: z.enum(["warn", "refuse"]).describe("What a balance below zero does"),
  paid: z.boolean().describe("A label for payroll's export only"),
  active: z.boolean(),
  position: z.number(),
});

const leaveRequest = z.object({
  id: z.string(),
  account: z.string(),
  name: z.string(),
  type: z.object({ id: z.string(), name: z.string(), unit: leaveUnit }),
  startDate: z.string(),
  endDate: z.string(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  zone: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  state: z.enum(["requested", "approved", "declined", "cancelled"]),
  note: z.string().nullable(),
  askedBy: z.string(),
  askedAt: z.string(),
  decidedBy: z.string().nullable(),
  decidedByName: z.string().nullable(),
  decidedAt: z.string().nullable(),
  why: z.string().nullable(),
  days: z.array(z.object({ date: z.string(), asked: z.number(), approved: z.number().nullable() })),
  total: z.number().describe("The days' amounts summed: approved once approved, asked before"),
});

const covered = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
});

const leaveWarning = z.object({ code: z.literal("below_zero"), message: z.string() });

const leaveAsk = {
  type: z.string().min(1).max(64),
  startDate: localDate,
  endDate: localDate.optional().describe("The last whole day; leave out for one day"),
  startTime: localTime.optional().describe("Part of one day: its local start"),
  endTime: localTime.optional().describe("Part of one day: its local end"),
  amounts: z
    .array(z.object({ date: localDate, amount: z.number().int().min(0) }))
    .max(366)
    .optional()
    .describe("Each date's amount in the type's unit; the host's proposal where left out"),
  note: z.string().max(500).optional().describe("Seen by you and whoever approves leave only"),
  preview: z
    .boolean()
    .optional()
    .describe("Answer the proposed amounts, balance after and shifts covered; write nothing"),
};

const leaveAnswer = z.object({
  request: leaveRequest.nullable().describe("Null for a preview"),
  proposed: z.array(z.object({ date: z.string(), amount: z.number() })),
  balance: z.number().nullable().describe("Now, in the type's unit; null for a type with none"),
  balanceAfter: z.number().nullable(),
  shifts: z.array(covered).describe("Their shifts it covers that have not started"),
  shiftCount: z.number(),
  warnings: z.array(leaveWarning),
});

const shiftsOff = {
  offered: z.array(covered.extend({ told: z.number() })).describe("Taken off and offered"),
  uncovered: z.array(covered).describe("Taken off with nobody to offer it to: reassign them"),
};

const balanceItem = z.object({
  account: z.string(),
  name: z.string(),
  type: z.object({ id: z.string(), name: z.string(), unit: leaveUnit }),
  balance: z.number(),
});

const balancesAnswer = z.object({
  items: z.array(balanceItem),
  history: z
    .array(
      z.object({
        id: z.string(),
        amount: z.number(),
        why: z.enum(["set", "adjust", "approved", "cancelled"]),
        request: z.string().nullable(),
        note: z.string().nullable(),
        by: z.string(),
        byName: z.string(),
        at: z.string(),
      }),
    )
    .nullable()
    .describe("With account and type: the ledger's entries, newest first"),
});

export const leaveTypes = defineTool({
  description:
    "The kinds of leave the business offers, in order: each one's name, unit (hours or days), " +
    "whether it keeps a balance and what a balance below zero does, and whether it is paid. " +
    "None ship: the business sets them. inactive: also those no longer offered.",
  input: z.object({ inactive: z.boolean().optional() }),
  output: z.object({ items: z.array(leaveType) }),
  risk: "read",
  ...TEAM_TOOL,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.types", input)) as never,
});

export const requestLeave = defineTool({
  description:
    "Ask for leave of a type the business sets: whole days (startDate to endDate) or part of one " +
    "day (startDate, startTime, endTime), local dates. Each date's amount is proposed from your " +
    "rostered time that day (an hours type) or one day each (a days type); give amounts to " +
    "change them. Answers the balance after and the shifts it covers; preview writes nothing. " +
    "Whoever approves leave is told. A person's own act.",
  input: z.object(leaveAsk),
  output: leaveAnswer,
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  redact: ["note", "amounts"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.request", input)) as never,
});

export const cancelLeave = defineTool({
  description:
    "Cancel your own leave request: one still waiting, or an approved one that has not started " +
    "(the balance is given back; shifts it took you off are not). A person's own act.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: z.object({ request: leaveRequest }),
  risk: "write",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.cancel", input)) as never,
});

export const myLeave = defineTool({
  description:
    "Your own leave requests ending on or after `from` (a local date; all when left out), newest " +
    "first, each with its dates, amounts and state. A person's own read.",
  input: z.object({ from: localDate.optional() }),
  output: z.object({ items: z.array(leaveRequest) }),
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.mine", input)) as never,
});

export const myBalances = defineTool({
  description:
    "Your own leave balances, per type (with type, that type's history too): what the business " +
    "entered plus and minus the leave approved. Nothing accrues on its own. Nobody else's. A " +
    "person's own read.",
  input: z.object({ type: z.string().min(1).max(64).optional() }),
  output: balancesAnswer,
  risk: "read",
  ...TEAM_TOOL,
  humanOnly: true,
  auditReads: true,
  handler: async (input, ctx) => {
    // Your own: the account is the host-verified caller, never one the input names.
    const caller = ctx.caller;
    if (caller?.kind !== "staff") return { items: [], history: null };
    return (await ctx.ops.call("staffing.leave.balances", {
      ...input,
      account: caller.userId,
    })) as never;
  },
});

export const leavePending = defineTool({
  description:
    "Leave requests waiting for a decision, soonest first (at most 50), each with the balance " +
    "after it and the shifts it covers that have not started. Whoever approves leave, a person " +
    "only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      leaveRequest.extend({
        balanceAfter: z.number().nullable(),
        shifts: z.array(covered),
        shiftCount: z.number(),
      }),
    ),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  auditReads: true,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.leave.pending", {})) as never,
});

export const approveLeave = defineTool({
  description:
    "Approve a leave request, as asked or with amounts changed. In one step: the balance entry " +
    "(refused below zero for a type that refuses it, warned otherwise), the person away then, " +
    "and the person taken off each shift it covers that has not started, each offered to " +
    "everyone who could take it. Answers which shifts were offered and which nobody could be " +
    "offered. Never your own. Whoever approves leave, a person only.",
  input: z.object({
    id: z.string().min(1).max(64),
    amounts: leaveAsk.amounts,
  }),
  output: z.object({ request: leaveRequest, warnings: z.array(leaveWarning), ...shiftsOff }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["amounts"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.approve", input)) as never,
});

export const declineLeave = defineTool({
  description:
    "Decline a leave request, saying why (seen by them and whoever approves leave). They are " +
    "told. Never your own. Whoever approves leave, a person only.",
  input: z.object({ id: z.string().min(1).max(64), why: decisionWhy }),
  output: z.object({ request: leaveRequest }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["why"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.decline", input)) as never,
});

export const requestLeaveFor = defineTool({
  description:
    "Ask for leave for someone else (account), as requestLeave takes it; with approve, record it " +
    "already approved in the same step (a sick day phoned in), with everything approving does. " +
    "Never for yourself. Whoever approves leave, a person only.",
  input: z.object({
    account: z.string().min(1).max(64),
    ...leaveAsk,
    approve: z.boolean().optional(),
  }),
  output: leaveAnswer.extend(shiftsOff),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["note", "amounts"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.requestFor", input)) as never,
});

export const cancelApprovedLeave = defineTool({
  description:
    "Cancel someone's approved leave, saying why, while its pay period is open: the balance is " +
    "given back and they are no longer away; shifts it took them off are not given back " +
    "(reassign them). They and whoever rosters are told. Never your own. Whoever approves " +
    "leave, a person only.",
  input: z.object({ id: z.string().min(1).max(64), why: decisionWhy }),
  output: z.object({ request: leaveRequest }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["why"],
  handler: async (input, ctx) =>
    (await ctx.ops.call("staffing.leave.cancelApproved", input)) as never,
});

export const saveLeaveType = defineTool({
  description:
    "Add a kind of leave (leave out id) or change one: its name, unit (hours or days), whether " +
    "it keeps a balance, what a balance below zero does (warn or refuse), whether it is paid, " +
    "whether it is still offered and its place in the list. A type is made inactive, never " +
    "removed. Which types a business must offer is for it to confirm with its accountant or " +
    "lawyer. Whoever handles pay; an assistant may draft one, and a person applies it.",
  input: z.object({
    id: z.string().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(80),
    unit: leaveUnit,
    keepsBalance: z.boolean(),
    belowZero: z.enum(["warn", "refuse"]).optional(),
    paid: z.boolean(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(1000).optional(),
  }),
  output: z.object({ type: leaveType, created: z.boolean() }),
  risk: "write",
  permission: PAY,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.saveType", input)) as never,
});

export const leaveBalances = defineTool({
  description:
    "Leave balances: everyone's per type that keeps one, or one person's (account) for every " +
    "type, with type too that type's history. The ledger's sum, in the type's unit; nothing " +
    "accrues. Whoever handles pay, a person only.",
  input: z.object({
    account: z.string().min(1).max(64).optional(),
    type: z.string().min(1).max(64).optional(),
  }),
  output: balancesAnswer,
  risk: "read",
  permission: PAY,
  humanOnly: true,
  auditReads: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.balances", input)) as never,
});

/** A ledger entry's amount, in the type's unit, and the note saying what it is. */
const ledgerInput = {
  account: z.string().min(1).max(64),
  type: z.string().min(1).max(64),
  note: z.string().trim().min(1).max(500),
};

export const setBalance = defineTool({
  description:
    "Set someone's balance of a leave type to an amount (an opening balance), in the type's " +
    "unit, with a note: an entry of the ledger. Nothing accrues. They are told, never the " +
    "amount. Whoever handles pay, a person only.",
  input: z.object({
    ...ledgerInput,
    amount: z.number().int().min(-1_000_000).max(1_000_000),
  }),
  output: z.object({ account: z.string(), type: z.string(), entry: z.string() }),
  risk: "write",
  permission: PAY,
  humanOnly: true,
  redact: ["amount", "note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.setBalance", input)) as never,
});

export const adjustBalance = defineTool({
  description:
    "Add to or take from someone's balance of a leave type (a signed amount in the type's unit, " +
    "such as what the business worked out for a fortnight), with a note: an entry of the " +
    "ledger. Nothing accrues. They are told, never the amount. Whoever handles pay, a person only.",
  input: z.object({
    ...ledgerInput,
    amount: z
      .number()
      .int()
      .min(-1_000_000)
      .max(1_000_000)
      .refine((n) => n !== 0, "an adjustment is not zero"),
  }),
  output: z.object({ account: z.string(), type: z.string(), entry: z.string() }),
  risk: "write",
  permission: PAY,
  humanOnly: true,
  redact: ["amount", "note"],
  handler: async (input, ctx) => (await ctx.ops.call("staffing.leave.adjust", input)) as never,
});
