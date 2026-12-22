// The Signage tools (stage 83 step 5). They become operations x.signage.<tool>, run in the sandbox,
// and reach the host only through ctx.ops.
//
// Two kinds:
// - Slides, for staff who run the screens (the core permission screens:control, admins and anyone
//   an admin grants it): list, check, add, change and remove. A slide's HTML is written only here
//   (the field is `readOnly`): every write is checked (slide-html.ts), and a slide holding a
//   script, an event attribute, a `javascript:` link, an embedded page or a picture from outside
//   the host's media is refused with the reason. The assistant writes slides through these too.
// - The views' reads, for a screen (open to `device` only, the permission signage:screen, which
//   no staff role holds; ADR 1032): what a screen reads for the view it shows, called by the host
//   with exactly the arguments it shows. Home, the message, the timer, the slides and the quiet
//   page are about no one person, so a screen may choose each itself from its remote
//   (`selfSelect`). The timer's state is its arguments: the screen counts it locally from them.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { checkSlideHtml, MAX_SLIDE_HTML } from "./slide-html.ts";

export const SLIDE = "signage.slide";
/** Staff who run the screens: the core permission (ADR 1032). */
export const CONTROL = "screens:control";
/** A screen showing one of this pack's views (no staff role holds it). */
export const SCREEN = "signage:screen";

/** The most slides a list or a screen reads. */
export const SLIDES_MAX = 100;

interface RecordShape {
  id: string;
  values: Record<string, unknown>;
}

const id = z.string().min(1).max(64);
/** A day that is on the calendar (never 2026-02-30: such a slide would be on and never show). */
const realDay = (value: string): boolean => {
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
};
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "A date: YYYY-MM-DD")
  .refine(realDay, "A day on the calendar");
const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number | null =>
  typeof v === "number" ? v : v == null || v === "" ? null : Number(v);

// --- Slides --------------------------------------------------------------------------------------

const problem = z.object({ rule: z.string(), message: z.string() });

const slideOut = z.object({
  id: z.string(),
  title: z.string(),
  html: z.string(),
  enabled: z.boolean().describe("Shown on the screens (between its dates, when it has them)"),
  order: z.number().describe("Where it comes in the turn: lower first"),
  startsOn: z.string().nullable().describe("The first day it shows, a local date"),
  endsOn: z.string().nullable().describe("The last day it shows, a local date"),
  seconds: z.number().nullable().describe("How long it shows; empty: each screen's interval"),
  problems: z
    .array(problem)
    .describe("What a screen would refuse in it now (never shown while there is one)"),
});
export type SlideOut = z.infer<typeof slideOut>;

function slideOf(record: RecordShape): SlideOut {
  const v = record.values;
  const html = text(v.html) ?? "";
  return {
    id: record.id,
    title: text(v.title) ?? "",
    html,
    enabled: v.enabled === true || v.enabled === 1,
    order: num(v.order) ?? 0,
    startsOn: text(v.startsOn),
    endsOn: text(v.endsOn),
    seconds: num(v.seconds),
    problems: checkSlideHtml(html),
  };
}

/** Every slide, in its turn (order, then title). */
async function allSlides(ctx: ExtensionContext): Promise<RecordShape[]> {
  const page = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
    object: SLIDE,
    sort: { field: "order", direction: "asc" },
    limit: SLIDES_MAX,
  });
  return [...page.items].sort(
    (a, b) =>
      (num(a.values.order) ?? 0) - (num(b.values.order) ?? 0) ||
      String(a.values.title ?? "").localeCompare(String(b.values.title ?? "")),
  );
}

/** Refuses HTML a screen would never show, naming each reason (`slide_html`). */
function assertSafe(html: string): void {
  const problems = checkSlideHtml(html);
  if (problems.length) {
    throw new OpsCallError(
      "invalid_input",
      `This slide can't be saved: ${problems.map((p) => p.message).join(" ")}`,
      { rule: "slide_html", field: "html", problems },
    );
  }
}

/** Refuses a last day before the first: the slide would be on and never show (`slide_days`). */
function assertDays(startsOn: string | null, endsOn: string | null): void {
  if (startsOn && endsOn && endsOn < startsOn) {
    throw new OpsCallError(
      "invalid_input",
      "This slide's last day is before its first day, so it would never show. Change one of them.",
      { rule: "slide_days", field: "endsOn" },
    );
  }
}

const slideFields = {
  title: z.string().trim().min(1).max(120).describe("What the slide is, for staff: not shown"),
  html: z
    .string()
    .max(MAX_SLIDE_HTML)
    .describe(
      "The slide: HTML for a 1920 by 1080 canvas. No script, event attributes, javascript: links, " +
        "frames or forms; pictures only from the media library (/api/media/<id>) or small inline " +
        "data:image pictures; fonts only from Google Fonts.",
    ),
  enabled: z.boolean().optional().describe("Shown on the screens; off keeps it as a draft"),
  order: z.number().int().min(0).max(10_000).optional().describe("Lower comes first"),
  startsOn: date.nullable().optional().describe("The first day it shows"),
  endsOn: date.nullable().optional().describe("The last day it shows"),
  seconds: z
    .number()
    .int()
    .min(5)
    .max(300)
    .nullable()
    .optional()
    .describe("How long it shows, 5 to 300 seconds; left out, each screen's interval"),
};

function valuesOf(input: Partial<Record<keyof typeof slideFields, unknown>>) {
  const values: Record<string, unknown> = {};
  for (const key of Object.keys(slideFields) as (keyof typeof slideFields)[]) {
    if (input[key] !== undefined) values[key] = input[key];
  }
  return values;
}

export const slides = defineTool({
  description:
    "The slides the business's screens turn through: each one's title, HTML, whether it is on, " +
    "its place in the turn, its dates, how long it shows, and anything a screen would refuse in " +
    "it. Staff who run the screens. Read-only.",
  input: z.object({}),
  output: z.object({ slides: z.array(slideOut) }),
  risk: "read",
  corePermission: CONTROL,
  handler: async (_input, ctx) => ({ slides: (await allSlides(ctx)).map(slideOf) }),
});

export const slideCheck = defineTool({
  description:
    "Check a slide's HTML before saving it: what a screen would refuse, each with what to change " +
    "(a script, an event attribute, a javascript: link, a frame or form, a picture from outside the " +
    "media library, a font from outside Google Fonts, too long). Empty when it may be saved. " +
    "Read-only.",
  input: z.object({ html: z.string().max(MAX_SLIDE_HTML * 2) }),
  output: z.object({ problems: z.array(problem) }),
  risk: "read",
  corePermission: CONTROL,
  handler: async (input) => ({ problems: checkSlideHtml(input.html) }),
});

export const slideCreate = defineTool({
  description:
    "Add a slide for the business's screens: a title for staff and its HTML (a 1920 by 1080 " +
    "canvas), on or off, its place in the turn, the days it shows and how long. Refused, with " +
    "each reason, when the HTML holds what a screen never shows. Staff who run the screens.",
  input: z.object(slideFields),
  output: slideOut,
  risk: "write",
  corePermission: CONTROL,
  // A slide's words are on a wall for everyone; its HTML is long. The audit keeps its title.
  redact: ["html"],
  async handler(input, ctx) {
    assertSafe(input.html);
    assertDays(input.startsOn ?? null, input.endsOn ?? null);
    const record = await ctx.ops.call<RecordShape>("record.create", {
      object: SLIDE,
      values: { enabled: false, order: 100, ...valuesOf(input) },
    });
    return slideOf(record);
  },
});

export const slideUpdate = defineTool({
  description:
    "Change a slide: its title, HTML, whether it is on, its place, its days or how long it " +
    "shows. Only what is given changes. New HTML is checked as when it was added. Staff who run " +
    "the screens.",
  input: z.object({
    id,
    title: slideFields.title.optional(),
    html: slideFields.html.optional(),
    enabled: slideFields.enabled,
    order: slideFields.order,
    startsOn: slideFields.startsOn,
    endsOn: slideFields.endsOn,
    seconds: slideFields.seconds,
  }),
  output: slideOut,
  risk: "write",
  corePermission: CONTROL,
  redact: ["html"],
  async handler(input, ctx) {
    if (input.html !== undefined) assertSafe(input.html);
    if (input.startsOn !== undefined || input.endsOn !== undefined) {
      // The day not given is the one the slide has.
      let { startsOn, endsOn } = input;
      if (startsOn === undefined || endsOn === undefined) {
        const now = await ctx.ops.call<RecordShape>("record.get", { object: SLIDE, id: input.id });
        if (startsOn === undefined) startsOn = text(now.values.startsOn);
        if (endsOn === undefined) endsOn = text(now.values.endsOn);
      }
      assertDays(startsOn ?? null, endsOn ?? null);
    }
    const record = await ctx.ops.call<RecordShape>("record.update", {
      object: SLIDE,
      id: input.id,
      values: valuesOf(input),
    });
    return slideOf(record);
  },
});

export const slideRemove = defineTool({
  description:
    "Take a slide off the screens for good: it goes to the Trash, from where it can be brought " +
    "back. To stop showing it for a while, switch it off instead. Staff who run the screens.",
  input: z.object({ id }),
  output: z.object({ id: z.string(), removed: z.literal(true) }),
  risk: "destructive",
  corePermission: CONTROL,
  async handler(input, ctx) {
    await ctx.ops.call("record.delete", { object: SLIDE, id: input.id });
    return { id: input.id, removed: true as const };
  },
});

// --- What a screen reads -------------------------------------------------------------------------

/** One of the views' reads: open to a screen showing it, and nobody else (ADR 1032). */
const viewRead = { risk: "read", audiences: ["device"], permission: SCREEN } as const;

export const homeView = defineTool({
  description:
    "A screen's home: its menu of what it may show, with the time. Called by a screen showing it.",
  input: z.object({}),
  output: z.object({}),
  ...viewRead,
  handler: async () => ({}),
});

export const messageView = defineTool({
  description:
    "A message on a screen: a headline and a line under it, as staff wrote them. Called by a " +
    "screen showing it, with them.",
  input: z.object({
    headline: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe("Large, a few words; left out, the screen says there is no message"),
    sub: z.string().trim().max(160).optional().describe("A line under it"),
  }),
  output: z.object({ headline: z.string().nullable(), sub: z.string().nullable() }),
  ...viewRead,
  handler: async (input) => ({ headline: input.headline ?? null, sub: input.sub ?? null }),
});

const instant = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/, "An instant: ISO 8601, UTC");

/**
 * A timer as data (as the screen counts it): its kind and lengths, and its run. Elapsed time is
 * (pausedAt, or now) - startedAt - pausedMs; not started while startedAt is empty. A timer that
 * has run its length is finished: that is worked out, never stored.
 */
export const timerArgs = z.object({
  mode: z.enum(["countdown", "stopwatch", "intervals"]).describe("Down, up, or work and rest"),
  label: z.string().trim().max(40).optional().describe('A name on the clock ("Tabata")'),
  countdownSeconds: z.number().int().min(5).max(5940).optional(),
  capSeconds: z.number().int().min(0).max(5940).optional().describe("A stopwatch's cap; 0 none"),
  workSeconds: z.number().int().min(5).max(1800).optional(),
  restSeconds: z.number().int().min(0).max(1800).optional(),
  rounds: z.number().int().min(1).max(99).optional(),
  leadInSeconds: z.number().int().min(0).max(10).optional().describe("A 3-2-1 before it starts"),
  startedAt: instant.optional().describe("When it started; left out, it is set and waiting"),
  pausedAt: instant.optional().describe("When it was paused; left out, it is running"),
  pausedMs: z.number().int().min(0).max(864_000_000).optional().describe("Time paused before"),
  setup: z
    .boolean()
    .optional()
    .describe("Showing its settings to change before it starts, not its clock"),
});
export type TimerArgs = z.infer<typeof timerArgs>;

export const timerView = defineTool({
  description:
    "A timer on a screen (a countdown, a stopwatch, or work and rest rounds): set, running or " +
    "paused, counted by the screen from these. Called by a screen showing it, with them.",
  input: timerArgs,
  output: timerArgs,
  ...viewRead,
  handler: async (input) => input,
});

export const slidesView = defineTool({
  description:
    "The slides a screen turns through: those switched on, in their turn, each with its HTML " +
    "and how long it shows, and its days (the screen shows a slide on its days only). A slide " +
    "the check refuses is never sent. Called by a screen showing them.",
  input: z.object({}),
  output: z.object({
    slides: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        html: z.string(),
        seconds: z.number().nullable(),
        startsOn: z.string().nullable(),
        endsOn: z.string().nullable(),
      }),
    ),
  }),
  ...viewRead,
  async handler(_input, ctx) {
    const shown = (await allSlides(ctx))
      .map(slideOf)
      .filter((s) => s.enabled && s.problems.length === 0);
    return {
      slides: shown.map(({ id, title, html, seconds, startsOn, endsOn }) => ({
        id,
        title,
        html,
        seconds,
        startsOn,
        endsOn,
      })),
    };
  },
});

export const idleView = defineTool({
  description:
    "A screen's quiet page: the business's name and the time, dimmed, for when it is closed. " +
    "Called by a screen showing it.",
  input: z.object({}),
  output: z.object({}),
  ...viewRead,
  handler: async () => ({}),
});
