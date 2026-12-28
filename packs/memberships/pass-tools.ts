// The passes' staff tools (stage 182): saving a pass type from the pass editor, and starting a pass
// or moving its days with a reason. What a pass pays for, when its days start and that they are whole
// days is the host's (ADR 2420); a tool says which, and reports what the host answered.
import {
  defineTool,
  type ExtensionContext,
  momentAt,
  needsSchema,
  needsStored,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { age, agesIn, noPostcodes, refuse, status, whoTerms } from "./plan-tools.ts";
import { id, num, type RecordShape, STARTS, signed, text, worksAt } from "./tools.ts";

const PASS = "memberships.pass";
const PASSTYPE = "memberships.passtype";

const count = (most: number) => z.number().int().min(1).max(most).nullable().default(null);
const minute = z.number().int().min(0).max(1440).nullable().default(null);
const ids = z.array(id).max(200).default([]);

export const savePassType = defineTool({
  description:
    "For staff: save a pass type, a new one or one there is. Give the whole of it: a field left out " +
    "is emptied, but `needs` and where it works, which stay. A pass has a number of classes (`uses`), days it lasts (`validDays`), or both: with " +
    "days alone it is a day pass, as many as they like for so many days in a row. `startsOn` says " +
    "what starts its days: bought (or, with `firstDayAhead`, the day the buyer picks), the first " +
    "booking, the first visit, or the day staff start it, by `startWithinMonths` from buying it. " +
    "Changing one changes nothing for passes already held but the rooms it pays for and whether " +
    "their classes can be made up. `status` on_sale sells it, draft keeps it to staff, retired stops " +
    "selling it. For a person with the memberships:plans permission; anyone else's waits for a " +
    "person to approve. Returns the pass type's id.",
  input: z.object({
    passTypeId: id.optional().describe("The pass type to change; left out, a new one"),
    title: z.string().trim().min(1).max(200),
    summary: z.string().trim().max(300).nullable().default(null),
    description: z.string().trim().max(5000).nullable().default(null),
    price: z.number().min(0).max(1_000_000).describe("In the major unit; 0 is a price"),
    uses: count(1000).describe("Classes in all; null: as many as they like, for its days"),
    validDays: count(3650).describe("Days it lasts; null: until it is used"),
    startsOn: z
      .enum(STARTS)
      .nullable()
      .default("bought")
      .describe("Null, for one from before: from the minute it is bought to that time of day"),
    startWithinMonths: count(60).describe("With another start than bought; null: no limit"),
    firstDayAhead: z
      .number()
      .int()
      .min(0)
      .max(365)
      .nullable()
      .default(null)
      .describe("With bought: the buyer picks the first day, up to so many days ahead"),
    covers: z
      .array(z.enum(["classes", "sessions", "rooms"]))
      .max(3)
      .default([])
      .describe("What it pays for; empty: classes"),
    classTypes: ids.describe("Class type ids; empty: every class type"),
    services: ids.describe("One-to-one services; empty: every one"),
    rooms: ids.describe("Room ids, when it pays for rooms; empty: every room"),
    sessionUses: count(100).describe("How many of its classes one one-to-one session takes"),
    weekdays: z
      .array(z.enum(["1", "2", "3", "4", "5", "6", "7"]))
      .max(7)
      .default([])
      .describe("1 Monday to 7 Sunday; empty: every day"),
    fromMinute: minute.describe("For what starts at or after, minutes after midnight"),
    untilMinute: minute.describe("For what starts before, minutes after midnight"),
    makeUps: z.boolean().default(true).describe("Its missed classes can be made up"),
    onePerPerson: z.boolean().default(false).describe("An intro offer: one per person"),
    onceEveryMonths: count(120).describe(
      "With onePerPerson: they may have another so many months after the last; null: once, for good",
    ),
    suggestPlan: id.nullable().default(null).describe("The plan to suggest before it ends"),
    agesFrom: age.nullable().default(null),
    agesTo: age.nullable().default(null),
    agesIn: agesIn.default("years"),
    worksAt: worksAt
      .optional()
      .describe("Where it works; left out, as it is (a new one: every location)"),
    locations: z.array(id).max(100).optional().describe("With `chosen`: the locations it works at"),
    needs: needsSchema
      .nullable()
      .optional()
      .describe("A level or a skill somebody has first; null: nothing. Left out, it stays"),
    ...whoTerms,
    status: status.default("draft"),
  }),
  output: z.object({ passTypeId: z.string(), status }),
  risk: "write",
  personApproves: true,
  permission: "memberships:plans",
  async handler(input, ctx) {
    const { passTypeId, needs, ...fields } = input;
    if (!fields.uses && !fields.validDays) {
      refuse("Say how many classes it has, or how many days it lasts", {
        rule: "uses_or_days",
        field: "uses",
      });
    }
    const later = fields.startsOn !== null && fields.startsOn !== "bought";
    if (later && !fields.validDays) {
      refuse("Say how many days it lasts from when it starts", {
        rule: "days",
        field: "validDays",
      });
    }
    if (
      fields.fromMinute !== null &&
      fields.untilMinute !== null &&
      fields.fromMinute >= fields.untilMinute
    ) {
      refuse("The first time must be before the last", { rule: "times", field: "untilMinute" });
    }
    if (fields.agesFrom !== null && fields.agesTo !== null && fields.agesFrom > fields.agesTo) {
      refuse("The oldest age can't be under the youngest", { rule: "ages", field: "agesTo" });
    }
    if (fields.worksAt === "chosen" && !fields.locations?.length) {
      refuse("Choose where the pass works", { rule: "locations", field: "locations" });
    }
    noPostcodes(fields, { field: "whoPostcodes" });
    const pays = (what: "classes" | "sessions" | "rooms") =>
      fields.covers.includes(what) || (what === "classes" && !fields.covers.length);
    const values = {
      ...fields,
      // What no longer goes with the rest is emptied, so nothing hidden stays in force.
      classTypes: pays("classes") ? fields.classTypes : [],
      services: pays("sessions") ? fields.services : [],
      rooms: pays("rooms") ? fields.rooms : [],
      sessionUses: pays("sessions") && fields.uses ? fields.sessionUses : null,
      startWithinMonths: later ? fields.startWithinMonths : null,
      firstDayAhead: fields.startsOn === "bought" ? fields.firstDayAhead : null,
      onceEveryMonths: fields.onePerPerson ? fields.onceEveryMonths : null,
      ...(needs === undefined ? {} : { needs: needsStored(needs) }),
      // Only a chosen list has locations: an old one never comes back with it.
      ...(fields.worksAt && fields.worksAt !== "chosen" ? { locations: null } : {}),
    };
    if (passTypeId) {
      await ctx.ops.call("record.update", { object: PASSTYPE, id: passTypeId, values });
      return { passTypeId, status: fields.status };
    }
    const made = await ctx.ops.call<RecordShape>("record.create", { object: PASSTYPE, values });
    return { passTypeId: made.id, status: fields.status };
  },
});

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

/** A date so many days on: dates are counted, never clocks. */
const daysOn = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00.000Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The first and the last moment of a date, by the business's clock. */
async function wholeDay(ctx: ExtensionContext) {
  const { timezone } = await ctx.ops.call<{ timezone: string }>("settings.timezone", {});
  return {
    first: (date: string) => momentAt(date, 0, 0, timezone),
    last: (date: string) =>
      new Date(Date.parse(momentAt(daysOn(date, 1), 0, 0, timezone)) - 1).toISOString(),
  };
}

export const movePass = defineTool({
  description:
    "Start a person's pass, or move its days, with the reason (they were sick, they were signed " +
    "off). With `firstDay`, its days start then: a pass that has a number of days lasts them from " +
    "that day, unless `lastDay` says another end. With `lastDay` alone, it ends at the end of that " +
    "day; for one whose days have not started, that is the last day they can. Classes already " +
    "booked with it stay booked. A person on the staff only, with the memberships:passes " +
    "permission. Returns its days.",
  input: z.object({
    passId: id,
    firstDay: day.describe("YYYY-MM-DD"),
    lastDay: day.describe("YYYY-MM-DD, that day included"),
    reason: z.string().trim().min(3).max(500),
  }),
  output: z.object({
    passId: z.string(),
    from: z.string().nullable(),
    until: z.string().nullable(),
  }),
  risk: "write",
  permission: "memberships:passes",
  humanOnly: true,
  async handler(input, ctx) {
    const { firstDay, lastDay } = input;
    if (!firstDay && !lastDay) {
      refuse("Choose the first day or the last one", { rule: "no_day" });
    }
    if (firstDay && lastDay && lastDay < firstDay) {
      refuse("The last day can't be before the first", { rule: "days", field: "lastDay" });
    }
    const { values } = await ctx.ops.call<RecordShape>("record.get", {
      object: PASS,
      id: input.passId,
    });
    if (values.status !== "active") {
      refuse("This pass is void. Give them another one", { rule: "void" });
    }
    const at = await wholeDay(ctx);
    const days = num(values.days);
    const from = firstDay ? at.first(firstDay) : text(values.from);
    const until = lastDay
      ? at.last(lastDay)
      : firstDay && days
        ? at.last(daysOn(firstDay, days - 1))
        : text(values.until);
    // Not started, `until` is only the last day it can be: with no days, nothing says when it ends.
    if (from && until && Date.parse(until) <= Date.parse(from)) {
      throw new OpsCallError("invalid_input", "The last day can't be before the first", {
        rule: "days",
        field: firstDay ? "firstDay" : "lastDay",
      });
    }
    await ctx.ops.call("record.update", {
      object: PASS,
      id: input.passId,
      values: {
        ...(firstDay ? { from } : {}),
        until,
        movedReason: signed(input.reason, ctx),
      },
    });
    return { passId: input.passId, from, until };
  },
});
