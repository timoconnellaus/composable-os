// A free first class (stage 187, ADR 2470): what a class type and the settings say of it, and the
// two tools its page uses. Who has been before, how many of a class go free and the booking itself
// are the host's (`freeFirst`, intake.firstOpen and intake.firstBook).
import { defineTool, FREE_FIRST_RULE, OpsCallError, type SettingSpec, z } from "@composable-os/sdk";
import { type ClassOut, classOutput, detailsOf, refusalOf, timetable } from "./tools.ts";

const BOOKING = "bookings.booking";
/** How far ahead the page looks for a class. */
const DAYS_AHEAD = 14;

/** What a class type says of it. */
export const FREE_CLASS_FIELDS = {
  freeFirst: {
    type: "boolean",
    label: "Free for a first visit",
    description:
      "Someone who has never been can book one of its classes free, when Class settings gives a " +
      "free class for chosen class types only.",
    personApproves: true,
  },
} as const;

/** What a booking says of it (`freeFirst`). */
export const FREE_CLASS_SPEC = {
  mark: "free",
  given: "freeGiven",
  on: { setting: "freeClass", field: "freeFirst" },
  of: "class",
  kind: "class.classType",
  enter: "booked",
  // One missed, cancelled late or lost in a suspension is had. One cancelled in time or by the
  // business is not, nor one given away before the start, unless the business counts that as missed.
  counts: ["booked", "attended", "late_cancelled", "no_show", "no_show_given", "lost"],
  most: "freeClassMost",
  who: "freeClassWho",
  postcodes: "freeClassPostcodes",
} as const;

// Off by default, so a business already running offers none until it chooses to.
export const freeClassSettings = {
  freeClass: {
    type: "select",
    label: "Free first class",
    description:
      "Whether someone who has never been can book one class free on the website, with no card.",
    options: [
      { value: "off", label: "Off" },
      { value: "chosen", label: "Chosen class types" },
      { value: "all", label: "Every class type" },
    ],
    default: "off",
    personApproves: true,
  },
  freeClassMost: {
    type: "number",
    label: "Free first class: places in each class",
    description: "The most places in one class that go free. Empty: as many as are left.",
    default: 2,
    min: 1,
    max: 100,
    personApproves: true,
  },
  freeClassWho: {
    type: "select",
    label: "Free first class: who it is for",
    description: "Always people who have never been. People nearby give their postcode.",
    options: [
      { value: "new", label: "Anyone new" },
      { value: "locals", label: "New people who live nearby" },
    ],
    default: "new",
    personApproves: true,
  },
  freeClassPostcodes: {
    type: "text",
    label: "Free first class: postcodes",
    description: "The postcodes that count as nearby, with commas between them.",
    personApproves: true,
  },
} satisfies Record<string, SettingSpec>;

interface FirstOpen {
  on: boolean;
  mine: boolean;
  ids: string[];
  postcode: boolean;
  birthDate: boolean;
  offers: string;
  turnstile: boolean;
  shown: string | null;
}

export const freeClasses = defineTool({
  description:
    "The classes somebody who has never been can book free: in the next 14 days, open to book, " +
    "with a free place left. `on` is whether the business offers a free class, and `mine` whether " +
    "a signed-in customer can still have theirs. `asks` says what the form asks besides a name, " +
    "an email and a mobile, and `offers` is the question about offers by text, to show as it is. " +
    "Read-only.",
  input: z.object({
    location: z.string().min(1).max(64).optional().describe("Only classes at this location"),
  }),
  output: z.object({
    on: z.boolean(),
    mine: z.boolean(),
    classes: z.array(classOutput),
    asks: z.object({ postcode: z.boolean(), birthDate: z.boolean() }),
    offers: z.string(),
    turnstile: z.boolean().describe("Whether bookFree needs a Turnstile token"),
    shown: z.string().nullable().describe("Pass back to bookFree"),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const open = (ids: string[]) =>
      ctx.ops.call<FirstOpen>("intake.firstOpen", { object: BOOKING, ids });
    const first = await open([]);
    const { on, mine, offers, turnstile, shown } = first;
    const said = {
      on,
      mine,
      asks: { postcode: first.postcode, birthDate: first.birthDate },
      offers,
      turnstile,
      shown,
    };
    if (!on || !mine) return { ...said, classes: [] };
    const now = Date.now();
    const found: ClassOut[] = [];
    let skip: number | null = 0;
    while (skip !== null && found.length < 300) {
      const page: { classes: ClassOut[]; next: number | null } = await timetable.handler(
        {
          from: new Date(now).toISOString(),
          to: new Date(now + DAYS_AHEAD * 86_400_000).toISOString(),
          limit: 100,
          skip,
          ...(input.location ? { location: input.location } : {}),
        },
        ctx,
      );
      found.push(...page.classes);
      skip = page.next;
    }
    const bookable = found.filter(
      (c) =>
        c.state === "scheduled" &&
        !c.running &&
        !c.askFirst &&
        !c.turnUp &&
        !(c.opensAt && Date.parse(c.opensAt) > now) &&
        c.places.status !== "sold_out",
    );
    const free = new Set<string>();
    for (let at = 0; at < bookable.length; at += 100) {
      const some = await open(bookable.slice(at, at + 100).map((c) => c.id));
      for (const id of some.ids) free.add(id);
    }
    return { ...said, classes: bookable.filter((c) => free.has(c.id)) };
  },
});

export const bookFree = defineTool({
  description:
    "Books somebody who has never been into one class, free: no card, nothing owed. A visitor " +
    "gives their name, email, mobile and date of birth, and their yes or no to offers by text; a " +
    "signed-in customer books as themselves. Refused (rule free_first) for someone who has been " +
    "or has had theirs, and with a parent or guardian to book for anyone under 18.",
  input: z.object({
    classId: z.string().min(1).max(64),
    name: z.string().max(200).optional(),
    email: z.string().max(320).optional(),
    mobile: z.string().max(50).optional(),
    birthDate: z.string().date().optional(),
    postcode: z.string().max(20).optional(),
    offers: z.boolean().optional().describe("Their answer to `offers`; left out, not asked"),
    turnstileToken: z.string().max(4096).optional(),
    shown: z.string().max(200).optional().describe("From freeClasses"),
    website: z.string().max(1000).optional().describe("The hidden field a person leaves empty"),
  }),
  output: z.discriminatedUnion("result", [
    z.object({ result: z.literal("booked") }),
    z.object({
      result: z.literal("refused"),
      reason: z
        .string()
        .describe("had or first_visit: not new; adult, locals, ages, none_left, full, closed…"),
      field: z.string().nullable().describe("What to look at again: mobile, birthDate, postcode"),
      message: z.string().describe("What to tell them"),
    }),
  ]),
  risk: "write",
  audiences: ["customer", "public"],
  redact: [
    "name",
    "email",
    "mobile",
    "birthDate",
    "postcode",
    "turnstileToken",
    "shown",
    "website",
  ],
  async handler({ classId, website, ...typed }, ctx) {
    try {
      await ctx.ops.call("intake.firstBook", {
        object: BOOKING,
        id: classId,
        ...typed,
        ...(website ? { honeypot: website } : {}),
      });
    } catch (error) {
      const { rule, reason, field } = detailsOf(error);
      const own = rule === FREE_FIRST_RULE || rule === "intake_again" || rule === "intake_reload";
      if (error instanceof OpsCallError && (own || typeof field === "string")) {
        return {
          result: "refused" as const,
          reason: String(reason ?? rule ?? "check"),
          field: typeof field === "string" ? field : null,
          message: error.message,
        };
      }
      // Full, closed or over since it was listed: said as any booking's is.
      const refused = refusalOf(error, "book");
      return {
        result: "refused" as const,
        reason: refused.reason,
        field: null,
        message: refused.message,
      };
    }
    return { result: "booked" as const };
  },
});

export const freeClassTools = { freeClasses, bookFree };
