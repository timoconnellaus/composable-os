// Jobs' automations (stage 104 step 18, ADR 1850): a job's stage once its quote is accepted, the
// site of a job booked on the website, and the work a customer is due to have done again. A
// customer accepting a job's quote is the host's to record: it marks the job accepted and approves
// the quoted lines as they accept (`quoted`). What that means for the job's stage is the
// business's own pipeline, so it is done here, after.
import { defineAutomation, type ExtensionContext, OpsCallError } from "@composable-os/sdk";
import {
  type HostRecord,
  JOB,
  num,
  SERVICE,
  SITE,
  STAGE,
  text,
  VISIT,
  VISIT_TYPE,
} from "./tools.ts";

const isConflict = (error: unknown) => error instanceof OpsCallError && error.code === "conflict";
const isRefused = (error: unknown) =>
  error instanceof OpsCallError && (error.code === "invalid_input" || error.code === "not_found");

/**
 * Whether the host refused the move because the office moved the job a moment before, or because
 * the stage needs something else first (its site). Any other refusal is a fault, and fails the run.
 */
function leftToOffice(error: unknown): error is OpsCallError {
  if (!(error instanceof OpsCallError)) return false;
  const { rule, reason } = (error.details ?? {}) as { rule?: unknown; reason?: unknown };
  return (
    rule === "stage_required_fields" || reason === "not_in_position" || reason === "moved_meanwhile"
  );
}

/** The next stage of an open job's pipeline that a job enters only once it is accepted. */
async function acceptedStage(ctx: ExtensionContext, job: HostRecord): Promise<string | null> {
  const pipeline = text(job.values.pipeline);
  if (!pipeline || text(job.values.status) !== "open") return null;
  const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
    object: STAGE,
    filter: { field: "pipeline", op: "eq", value: pipeline },
    sort: { field: "position", direction: "asc" },
    limit: 100,
  });
  const position = (stage: HostRecord) => num(stage.values.position) ?? 0;
  const at = text(job.values.stage);
  const now = page.items.find((s) => s.id === at);
  // In a stage since put in the Trash: how far along it is cannot be told, so the office moves it.
  if (at && !now) return null;
  const next = page.items
    .filter((s) => position(s) > (now ? position(now) : 0))
    .sort((a, b) => position(a) - position(b))
    .find(
      (s) =>
        Array.isArray(s.values.requiredFields) && s.values.requiredFields.includes("acceptedAt"),
    );
  return next && text(next.values.type) === "open" ? next.id : null;
}

export const quoteAccepted = defineAutomation({
  label: "Move a job on when its quote is accepted",
  description:
    "When a customer accepts a job's quote, moves the job to the next stage of its pipeline that " +
    "needs the job accepted. A job already past it, or no longer open, stays where it is.",
  trigger: { type: "fieldChanged", object: JOB, field: "acceptedAt", from: null },
  conditions: { field: "acceptedBy", op: "eq", value: "quote" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "move",
      label: "Move the job to its Accepted stage",
      reads: [JOB, STAGE],
      writes: [{ object: JOB, action: "update" }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no job" };
    return step.do("move", async () => {
      const job = await ctx.ops.call<HostRecord>("record.get", { object: JOB, id });
      const stage = await acceptedStage(ctx, job);
      if (!stage) return { moved: false };
      const from = text(job.values.stage);
      try {
        await ctx.ops.call("record.update", {
          object: JOB,
          id,
          values: { stage },
          ...(from ? { from } : {}),
        });
      } catch (error) {
        // The job is accepted all the same, and the move is the office's.
        if (leftToOffice(error)) return { moved: false, reason: error.message };
        throw error;
      }
      return { moved: true };
    });
  },
});

// --- Work that is due again ----------------------------------------------------------------------

/** How far back the daily check looks for work that has come due: a late run misses nothing, and
 * a type of work first given its months does not call back years of customers. */
const DUE_WINDOW_DAYS = 31;
/** Services made in one run for one type of work, oldest first; the rest wait for the next day. */
export const DUE_BATCH = 100;
/** A customer has one service noted in this many days, so each gets its own reminder: a board has
 * one card for them, and the next service's reminder takes the place of one not sent yet. */
const NEXT_SERVICE_DAYS = 7;
/** Each morning's run starts minutes from the last one's: a week is a week all the same. */
const RUN_SLACK_MS = 3_600_000;
/** A customer with more services due than the window has weeks is still in the middle of them
 * while the last was noted in this many days: the rest are noted however long that takes. */
const STILL_NOTING_DAYS = NEXT_SERVICE_DAYS + DUE_WINDOW_DAYS;

/** `iso` moved by whole months, on the last day of a month too short for its day. */
export function addMonths(iso: string, months: number): string {
  const at = new Date(iso);
  const day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + months);
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  at.setUTCDate(Math.min(day, last));
  return at.toISOString();
}

/** Whether two jobs may be at the same place: a job with no site yet could be at any. */
const SAME_PLACE = (a: string, b: string) =>
  `(${a}.site IS NULL OR ${b}.site IS NULL OR ${a}.site = ${b}.site)`;

/**
 * Whether a job is of a type: its own, or that of a visit made on it. A job made by a booking form
 * on the website has no type of its own; its visit says what the work is.
 */
const IS_TYPE = (job: string, type: string) =>
  `(${job}.work_type = ${type} OR EXISTS (
    SELECT 1 FROM rec_x_jobs_visit tv
    WHERE tv.job = ${job}.id AND tv.visit_type = ${type}
      AND tv.state NOT IN ('missed', 'cancelled')))`;

/** Whether nothing yet says what a job is: no type, and no visit. */
const NOT_KNOWN = (job: string) =>
  `(${job}.work_type IS NULL AND NOT EXISTS (
    SELECT 1 FROM rec_x_jobs_visit kv
    WHERE kv.job = ${job}.id AND kv.state NOT IN ('missed', 'cancelled')))`;

/**
 * Paid jobs of the type `?1` closed from `?2` to `?3`, or earlier while their customer's services
 * are being noted one a week (one noted since `?5` that came due no later than the job, whose work
 * comes round after `?6` months), for a customer still on file (not in the
 * Trash) with nothing of that type in hand or since, no service made for the job already, and none
 * made for the customer since `?4`. A booking on the website since, that nothing says the type of,
 * may be this work asked for: it holds the reminder back until the office books its visit. A job
 * the office took itself holds nothing back.
 */
export const DUE_SQL = `
SELECT j.id AS id, j.customer AS customer, j.closed_at AS closed_at
FROM rec_x_jobs_job j
JOIN rec_person p ON p.id = j.customer
WHERE ${IS_TYPE("j", "?1")} AND j.status = 'won'
  AND j.closed_at < ?3
  AND (j.closed_at >= ?2 OR EXISTS (
    SELECT 1 FROM rec_x_jobs_service q
    WHERE q.customer = j.customer AND q.created_at > ?5
      AND q.due_on <= CAST(j.closed_at + make_interval(0, CAST(?6 AS integer)) AS date)))
  AND NOT EXISTS (
    SELECT 1 FROM rec_x_jobs_service s
    WHERE s.job = j.id OR (s.customer = j.customer AND s.created_at > ?4))
  AND NOT EXISTS (
    SELECT 1 FROM rec_x_jobs_job n
    WHERE n.customer = j.customer AND n.id <> j.id AND ${SAME_PLACE("n", "j")}
      AND ((${IS_TYPE("n", "?1")}
          AND (n.status = 'open' OR (n.status = 'won' AND n.closed_at > j.closed_at)))
        OR (n.status = 'open' AND n.source = 'website' AND n.created_at > j.closed_at
          AND ${NOT_KNOWN("n")})))
ORDER BY j.closed_at, j.id
LIMIT ${DUE_BATCH}`;

/**
 * Services still due whose customer has the work booked again (an open job with a visit on it, the
 * job or the visit of that type), or has had it done since without a visit here; with that job, an
 * open one before one already done.
 */
const BOOKED_SQL = `
SELECT s.id AS id, (
  SELECT n.id FROM rec_x_jobs_job n
  WHERE n.customer = s.customer AND n.id <> s.job AND ${SAME_PLACE("n", "o")}
    AND ${IS_TYPE("n", "s.work_type")}
    AND ((n.status = 'won' AND n.closed_at > o.closed_at)
      OR (n.status = 'open' AND EXISTS (
        SELECT 1 FROM rec_x_jobs_visit v
        WHERE v.job = n.id AND v.state NOT IN ('missed', 'cancelled'))))
  ORDER BY (n.status = 'open') DESC, n.created_at DESC, n.id
  LIMIT 1) AS next_job
FROM rec_x_jobs_service s
JOIN rec_x_jobs_job o ON o.id = s.job
WHERE s.state = 'due'`;

/** Marks booked every service whose work is booked again: one customer's, or everyone's. */
async function markBooked(ctx: ExtensionContext, customer: string | null): Promise<number> {
  const { rows } = await ctx.ops.call<{ rows: { id: string; next_job: string }[] }>("query.sql", {
    sql: `SELECT id, next_job FROM (${BOOKED_SQL}${customer ? " AND s.customer = ?1" : ""}) b
WHERE next_job IS NOT NULL ORDER BY id LIMIT ${DUE_BATCH}`,
    params: customer ? [customer] : [],
    maxRows: DUE_BATCH,
  });
  let booked = 0;
  for (const { id, next_job: nextJob } of rows) {
    try {
      await ctx.ops.call("record.update", {
        object: SERVICE,
        id,
        values: { state: "booked", nextJob },
        from: "due",
      });
      booked += 1;
    } catch (error) {
      // Marked in the same moment by the visit's own run, or the daily one.
      if (!isConflict(error)) throw error;
    }
  }
  return booked;
}

export const servicesDue = defineAutomation({
  label: "Note the work that is due again",
  description:
    "Every morning, for each type of work with months set in Due again after, notes the " +
    "customers whose last one was paid that long ago and who have none booked since. A customer " +
    "with several has one noted a week, the longest due first, and one with a booking on the " +
    "website that nobody has read yet waits. A board can move them and send their reminder.",
  trigger: { type: "schedule", cron: "0 8 * * *" },
  steps: [
    {
      name: "booked",
      label: "Mark the ones booked since",
      reads: [SERVICE, JOB, VISIT],
      calls: ["query.sql"],
      writes: [{ object: SERVICE, action: "update" }],
    },
    {
      name: "due",
      label: "Note the ones that have come due",
      reads: [VISIT_TYPE, JOB, SERVICE, "person"],
      calls: ["query.sql"],
      writes: [{ object: SERVICE, action: "create" }],
    },
  ],
  async run(_event, step, ctx) {
    const booked = await step.do("booked", () => markBooked(ctx, null));
    return step.do("due", async () => {
      const types = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: VISIT_TYPE,
        filter: { field: "dueAgainMonths", op: "gte", value: 1 },
        limit: 100,
      });
      const now = new Date();
      const from = new Date(now.getTime() - DUE_WINDOW_DAYS * 86_400_000).toISOString();
      const lately = new Date(
        now.getTime() - NEXT_SERVICE_DAYS * 86_400_000 + RUN_SLACK_MS,
      ).toISOString();
      const noting = new Date(now.getTime() - STILL_NOTING_DAYS * 86_400_000).toISOString();
      const found: { job: string; customer: string; type: HostRecord; dueOn: string }[] = [];
      for (const type of types.items) {
        const months = num(type.values.dueAgainMonths) ?? 0;
        const { rows } = await ctx.ops.call<{
          rows: { id: string; customer: string; closed_at: string }[];
        }>("query.sql", {
          sql: DUE_SQL,
          params: [
            type.id,
            addMonths(from, -months),
            addMonths(now.toISOString(), -months),
            lately,
            noting,
            String(months),
          ],
          maxRows: DUE_BATCH,
        });
        for (const job of rows) {
          const dueOn = addMonths(new Date(job.closed_at).toISOString(), months).slice(0, 10);
          found.push({ job: job.id, customer: job.customer, type, dueOn });
        }
      }
      // The longest due first, whatever the type of work.
      found.sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.job.localeCompare(b.job));
      const noted = new Set<string>();
      let due = 0;
      let skipped = 0;
      for (const { job, customer, type, dueOn } of found) {
        // Two of one customer's jobs in this run: the later one waits its week.
        if (noted.has(customer)) continue;
        try {
          await ctx.ops.call("record.create", {
            object: SERVICE,
            values: {
              title: `${text(type.values.name) ?? type.title} due`,
              customer,
              workType: type.id,
              job,
              dueOn,
            },
          });
          noted.add(customer);
          due += 1;
        } catch (error) {
          // One for a job: another run made it. One the host will not take (its customer put in
          // the Trash this moment) is left out: one customer never costs the others theirs.
          // Counted, so a run that leaves people out says so.
          if (!isConflict(error) && !isRefused(error)) throw error;
          if (!isConflict(error)) skipped += 1;
        }
      }
      return { due, booked, skipped };
    });
  },
});

export const serviceBooked = defineAutomation({
  label: "Mark work that was due as booked",
  description:
    "When a visit is booked for a customer whose work was due again, marks that work booked, " +
    "so their card moves on and no more reminders go.",
  trigger: { type: "record", object: VISIT, on: ["created"] },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "booked",
      label: "Mark the customer's service booked",
      reads: [JOB, SERVICE, VISIT],
      calls: ["query.sql"],
      writes: [{ object: SERVICE, action: "update" }],
    },
  ],
  async run(event, step, ctx) {
    const jobId = text(event.record?.data?.job);
    if (!jobId) return { skipped: "no job" };
    return step.do("booked", async () => {
      const job = await ctx.ops.call<HostRecord>("record.get", { object: JOB, id: jobId });
      const customer = text(job.values.customer);
      return { booked: customer ? await markBooked(ctx, customer) : 0 };
    });
  },
});

export const serviceDeleted = defineAutomation({
  label: "Keep a deleted service as not needed",
  description:
    "When a service due is put in the Trash, brings it back as Not needed: the check each " +
    "morning would otherwise note the same work again.",
  trigger: { type: "record", object: SERVICE, on: ["deleted"] },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "keep",
      label: "Mark the service not needed",
      reads: [SERVICE],
      calls: ["record.restore"],
      writes: [{ object: SERVICE, action: "update" }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { kept: false };
    return step.do("keep", async () => {
      try {
        await ctx.ops.call("record.restore", { object: SERVICE, id });
      } catch (error) {
        // Restored already, by a person or an earlier try; or gone for good.
        if (!isRefused(error)) throw error;
      }
      try {
        await ctx.ops.call("record.update", {
          object: SERVICE,
          id,
          values: { state: "notNeeded" },
          from: "due",
        });
        return { kept: true };
      } catch (error) {
        // Booked, or not needed already: it stays as it is.
        if (!isConflict(error) && !isRefused(error)) throw error;
        return { kept: false };
      }
    });
  },
});

// --- A booking from the website --------------------------------------------------------------------

/** Street words written short, so "Example Street" and "Example St" are one street. */
const SHORT: Record<string, string> = {
  street: "st",
  road: "rd",
  avenue: "ave",
  av: "ave",
  drive: "dr",
  lane: "ln",
  place: "pl",
  court: "ct",
  crescent: "cres",
  highway: "hwy",
  parade: "pde",
  terrace: "tce",
};

/** An address as its words, for comparing: no capitals or punctuation, street words short. "2/14"
 * stays one word: a flat's number is never the street's. */
const addressWords = (value: unknown): string[] =>
  (text(value) ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}/-]+/u)
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .map((word) => SHORT[word] ?? word);

const startsWith = (words: string[], phrase: string[]) =>
  phrase.length > 0 && phrase.every((word, i) => words[i] === word);

/** Whether words are only these phrases, each whole and at most once, in any order: "Sydney" is
 * not "North Sydney". */
const onlyPhrases = (words: string[], phrases: string[][]): boolean =>
  !words.length ||
  phrases.some(
    (phrase, i) =>
      startsWith(words, phrase) &&
      onlyPhrases(
        words.slice(phrase.length),
        phrases.filter((_, j) => j !== i),
      ),
  );

/**
 * Whether what a customer typed is this site: its name, or its street line with nothing else but
 * its own suburb, region, postcode and country. A site with a second line (a flat) is only the one
 * typed when the flat was typed too, before the street line or after it.
 */
export function isSiteTyped(typed: string, site: Record<string, unknown>): boolean {
  const words = addressWords(typed);
  // Nothing to compare by ("???"): only the very same text, so a second try finds what it made.
  if (!words.length) return text(site.name)?.trim() === typed.trim();
  const line = addressWords(site.line1);
  const flat = addressWords(site.line2);
  const name = addressWords(site.name);
  // A flat's site is often named by its street line, which says nothing of the flat.
  // And a name that is itself an address ("12 High St") says nothing of a site that has another.
  const elsewhere =
    line.length > 0 &&
    /^\d/.test(name[0] ?? "") &&
    !(startsWith(name, line) || startsWith(line, name));
  const named = !elsewhere && (!flat.length || !startsWith(name, line));
  if (named && name.join(" ") === words.join(" ")) return true;
  const places = [site.suburb, site.region, site.postcode, site.country]
    .map(addressWords)
    .filter((phrase) => phrase.length);
  if (!flat.length) return startsWith(words, line) && onlyPhrases(words.slice(line.length), places);
  const flatFirst = [...flat, ...line];
  const flatAfter = [...line, ...flat];
  return [flatFirst, flatAfter].some(
    (start) =>
      line.length > 0 && startsWith(words, start) && onlyPhrases(words.slice(start.length), places),
  );
}

/** Every site of a customer's, however many. */
async function sitesOf(ctx: ExtensionContext, customer: string): Promise<HostRecord[]> {
  const sites: HostRecord[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: HostRecord[]; nextCursor?: string | null } = await ctx.ops.call(
      "record.list",
      {
        object: SITE,
        filter: { field: "customer", op: "eq", value: customer },
        limit: 100,
        ...(cursor ? { cursor } : {}),
      },
    );
    sites.push(...page.items);
    cursor = page.nextCursor ?? null;
  } while (cursor);
  return sites;
}

export const bookingSite = defineAutomation({
  label: "Make the site for a website booking",
  description:
    "When a booking form on the website makes a job, makes the job's site from the address the " +
    "customer typed, or uses the site they already have there. Where two of their sites fit, the " +
    "office chooses.",
  trigger: { type: "record", object: JOB, on: ["created"] },
  conditions: { field: "source", op: "eq", value: "website" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "site",
      label: "Give the job its site",
      reads: [JOB, SITE],
      writes: [
        { object: SITE, action: "create" },
        { object: JOB, action: "update" },
      ],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no job" };
    return step.do("site", async () => {
      const job = await ctx.ops.call<HostRecord>("record.get", { object: JOB, id });
      const address = text(job.values.addressGiven)?.trim();
      const customer = text(job.values.customer);
      // The office gave it one a moment before: theirs stays.
      if (!address || !customer || text(job.values.site)) return { made: false };
      // One place is one site, whether they booked before or this run is a second try.
      const fits = (await sitesOf(ctx, customer)).filter((s) => isSiteTyped(address, s.values));
      // Two fit ("12 High St", in two suburbs): the job shows what was typed, and has no site.
      if (fits.length > 1) return { made: false };
      const known = fits[0];
      const site =
        known ??
        (await ctx.ops.call<HostRecord>("record.create", {
          object: SITE,
          values: { name: address, line1: address, customer },
        }));
      // The office may have chosen one while this was looking.
      const now = await ctx.ops.call<HostRecord>("record.get", { object: JOB, id });
      if (text(now.values.site)) return { made: !known };
      await ctx.ops.call("record.update", { object: JOB, id, values: { site: site.id } });
      return { made: !known };
    });
  },
});

export const jobAutomations = {
  quoteAccepted,
  servicesDue,
  serviceBooked,
  serviceDeleted,
  bookingSite,
};
