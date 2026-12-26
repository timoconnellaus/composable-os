// A customer's own calendar (`me.calendar`, stage 142, ADR 2020): everything booked for them and
// for the children they act for, in time order, whichever pack it is. A pack joins by declaring
// `calendarEntry` (ADR 0891); nothing here names one. It is the private feed's read
// (./calendar-entries.ts, through the visibility seam as the customer) with more shown, since it
// is read signed in and not by anyone who has an address: a place waited for, a booking still to
// pay, and what is past, each said in one of the fixed words (`CALENDAR_WORDS`).
//
// What the customer cancelled shows once its time has passed ("Cancelled"), never among what is
// coming; what the business called off shows at once, so nobody turns up for it.
//
// Cost: one bounded statement per declaring object, and the family, the settings and the packs'
// account sections.
import type { CalendarWord } from "@composable-os/sdk";
import { addDays, dateIn } from "@composable-os/sdk/display";
import { ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { inProductWords } from "../product.ts";
import { loadGeneralSettings } from "../settings.ts";
import { dependantFirstNames } from "../visibility/index.ts";
import { entryObjects, entryQuery, instant, shown } from "./calendar-entries.ts";
import { declaredSections } from "./portal.ts";

/** The most days one call may ask for: two months, and the month a screen shows. */
export const CALENDAR_MAX_DAYS = 62;
/** The most entries one call answers, soonest first; `more` says there were others. */
export const CALENDAR_MAX_ENTRIES = 500;

export interface CalendarItem {
  /** The object its record is of (`bookings.booking`): with `id`, what a screen opens. */
  kind: string;
  /** What that is called ("Booking", "Ticket"). */
  label: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  /** The zone its times are read in. */
  timeZone: string;
  place: string | null;
  /** Who runs it: a coach's name. */
  who: string | null;
  /** Whose it is: the customer (`self`, no name), or a child they act for, by first name. */
  person: { id: string; self: boolean; name: string | null };
  /** Who comes with them, the adult with a child: the customer (`self`) or another, by first name. */
  with: { self: boolean; name: string } | null;
  state: CalendarWord;
  /** The section of My account where its pack shows it (`me.portal`), or null. */
  section: string | null;
}

export interface CalendarAnswer {
  entries: CalendarItem[];
  more: boolean;
  /** The children they act for, whether or not anything is booked for them. */
  children: { id: string; name: string }[];
  timeZone: string;
}

/** What each state an object lists is called: `says`, and `booked` for a live one it leaves out. */
function wordsOf(object: ObjectDefinition): Map<string, CalendarWord> {
  const entry = object.calendarEntry;
  const words = new Map<string, CalendarWord>();
  for (const state of entry?.live ?? []) words.set(state, "booked");
  for (const [state, word] of Object.entries(entry?.says ?? {})) words.set(state, word);
  return words;
}

/** The customer's calendar from one date to another, both included, each entry in its own zone. */
export async function customerCalendar(
  ctx: HandlerContext,
  asked: { from: string; until: string },
  now: Date = new Date(ctx.now),
): Promise<CalendarAnswer> {
  const principal = ctx.principal;
  if (principal.kind !== "customer")
    return { entries: [], more: false, children: [], timeZone: "UTC" };
  if (asked.until < asked.from) {
    throw new ValidationError("until must be on or after from", { field: "until" });
  }
  if (asked.until > addDays(asked.from, CALENDAR_MAX_DAYS - 1)) {
    throw new ValidationError(`At most ${CALENDAR_MAX_DAYS} days a call`, { field: "until" });
  }
  // A day either side, whatever the zone: which local day an entry is on is decided below.
  const window = {
    from: Date.parse(`${addDays(asked.from, -1)}T00:00:00Z`) / 1000,
    to: Date.parse(`${addDays(asked.until, 2)}T00:00:00Z`) / 1000,
  };
  const queries = (await entryObjects(ctx.db)).flatMap((object) => {
    const words = wordsOf(object);
    const compiled = entryQuery(ctx, object, {
      ...window,
      states: [...words.keys()],
      limit: CALENDAR_MAX_ENTRIES + 1,
    });
    return compiled ? [{ object, words, compiled }] : [];
  });
  const [firstNames, general, sections, ...results] = await Promise.all([
    dependantFirstNames(ctx),
    loadGeneralSettings(ctx.db),
    declaredSections(ctx.db),
    ...queries.map((q) => q.compiled.query.execute(ctx.db)),
  ]);
  sections.sort((a, b) => a.section.order - b.section.order);

  const entries: CalendarItem[] = [];
  for (const [i, { object, words, compiled }] of queries.entries()) {
    const section = sections.find((s) => s.section.has.includes(object.name));
    const label = inProductWords(object.label);
    for (const row of results[i]?.rows ?? []) {
      const startsAt = instant(row.starts);
      const endsAt = instant(row.ends);
      const state = words.get(row.state);
      if (!startsAt || !endsAt || endsAt < startsAt || !state) continue;
      if (state === "cancelled" && Date.parse(startsAt) > now.getTime()) continue;
      const self = row.owner === principal.personId;
      // Neither the customer's nor a live dependant's cannot come from the seam: never shown.
      const name = self ? null : firstNames.get(row.owner);
      if (name === undefined) continue;
      const timeZone = typeof row.zone === "string" && row.zone ? row.zone : general.timezone;
      // Something ending at midnight is not on the day that begins then.
      const last = new Date(Math.max(Date.parse(startsAt), Date.parse(endsAt) - 1));
      if (dateIn(startsAt, timeZone) > asked.until || dateIn(last, timeZone) < asked.from) continue;
      const by = compiled.with ? shown(compiled.with.field, row.with_name) : null;
      entries.push({
        kind: object.name,
        label,
        id: row.id,
        title: shown(compiled.title.field, row.title) ?? label,
        startsAt,
        endsAt,
        timeZone,
        place: compiled.place ? shown(compiled.place.field, row.place) : null,
        who: compiled.who ? shown(compiled.who.field, row.who) : null,
        person: { id: row.owner, self, name },
        with: by ? { self: row.with_person === principal.personId, name: by } : null,
        state,
        section: section ? `${section.pack}.${section.key}` : null,
      });
    }
  }
  entries.sort(
    (a, b) =>
      a.startsAt.localeCompare(b.startsAt) ||
      a.kind.localeCompare(b.kind) ||
      a.id.localeCompare(b.id),
  );
  return {
    entries: entries.slice(0, CALENDAR_MAX_ENTRIES),
    more: entries.length > CALENDAR_MAX_ENTRIES,
    children: [...firstNames].map(([id, name]) => ({ id, name })),
    timeZone: general.timezone,
  };
}
