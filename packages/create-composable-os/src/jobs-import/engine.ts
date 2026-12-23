// `cos jobs import <folder>` (stage 132 steps 3 and 4): a trade business's customers, sites, open
// jobs and visits already booked, read by format.ts and written through the host's operations as
// the person running it. Pure but for the host it is given (import-door/host.ts), so the command
// and its tests on a real host run the same code.
//
// The order: types of work, businesses (`organisation.import`), customers (`person.import`),
// sites (`record.import`), jobs (`x.jobs.importJob`), visits (`x.jobs.importVisit`), parts
// (`record.import`). First the host is asked what every row would do (a dry run of each write);
// with `apply` the same rows are then written. A row whose parent was not brought in is skipped
// and says its parent's file and line.
//
// What an import never does: it sends nobody an email, a text or an invite, makes no account and
// no crew, sets no marketing yes, merges nobody, and changes nothing a person edited here (ADR
// 1760). The report names a row by its file and line and never repeats what a cell holds.
import type { ImportHost } from "../import-door/host.ts";
import { chunks, IMPORT_BATCH } from "../import-door/records.ts";
import { TRADE_FILES, type TradeFile, type TradeFolder, type TradeProblem } from "./format.ts";

/**
 * What became of a row. `new`, `updated`, `unchanged` and `on_file` went through; the rest were
 * left, each with a reason.
 */
export type TradeOutcome =
  | "new"
  | "updated"
  | "unchanged"
  | "on_file"
  | "may_be_on_file"
  | "conflict"
  | "left"
  | "skipped"
  | "refused";

export interface TradeRow {
  file: TradeFile;
  line: number;
  outcome: TradeOutcome;
  /** Why it was left, or a note on one that went through. Never a cell's content. */
  reason?: string;
}

export interface TradeReport {
  apply: boolean;
  rows: TradeRow[];
  /** What stops the run before anything is written, each with its file and line. */
  problems: TradeProblem[];
}

const THROUGH: readonly TradeOutcome[] = ["new", "updated", "unchanged", "on_file"];
/** Whether every row went through. */
export const allThrough = (report: TradeReport) =>
  report.rows.every((row) => THROUGH.includes(row.outcome));

interface Listed {
  items: { id: string; values: Record<string, unknown> }[];
}
interface DoorResult {
  key: string;
  id: string | null;
  outcome:
    | "created"
    | "updated"
    | "unchanged"
    | "on_file"
    | "possible_duplicate"
    | "conflict"
    | "invalid";
  fields: string[];
  problems: string[];
  matches?: { id: string }[];
}

const VISIT_TYPE = "jobs.visittype";
const SITE = "jobs.site";
const JOB = "jobs.job";
const CREW = "jobs.crewteam";
const PART = "stockkeeping.part";

/** A refusal's code and rule, whether the host's own or one a pack's tool passed on. */
function refusalOf(error: unknown): { code: string; rule: string | null } {
  const e = error as { code?: string; details?: Record<string, unknown> };
  const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
  const code = e.code === "extension_error" ? String(e.details?.code ?? e.code) : (e.code ?? "");
  return { code: code || "error", rule: typeof inner?.rule === "string" ? inner.rule : null };
}

/** A refusal in words, by its code and rule alone: the host's message may name someone. */
function refusalWords(error: unknown, visit = false): string {
  const { code, rule } = refusalOf(error);
  if (rule === "in_the_past") return "it starts before now";
  if (rule === "crew_not_working") return "nobody on the crew works that day";
  if (rule === "crew_empty") return "the crew has nobody on it";
  if (visit && code === "conflict") return "someone on it would be in two places at once";
  if (code === "plan_limit") return "the plan's limit of people and organisations is reached";
  if (code === "forbidden") return "your account may not do this";
  if (code === "not_found") return "something it names is not there any more";
  return `the host refused it (${rule ?? code})`;
}

/** Where a row is, as the report says it. */
const at = (file: TradeFile, line: number) => `${file}:${line}`;

/** A row's parent: its id when the host has it, and whether the row can go ahead. */
interface Parent {
  /** The record's id; null when a dry run would make it. */
  id: string | null;
  /** False when it was not brought in: its rows are skipped. */
  ok: boolean;
  at: string;
}

/**
 * The import. Problems (an account that may not run it, a member of staff or a crew the business
 * has not set up, a type of work nobody gave) stop it before anything is written.
 */
export async function runTradeImport(
  folder: TradeFolder,
  host: ImportHost,
  options: { apply: boolean; now?: () => number; progress?: (line: string) => void },
): Promise<TradeReport> {
  const now = options.now ?? Date.now;
  const report: TradeReport = { apply: options.apply, rows: [], problems: [] };
  const stop = (file: string, message: string) => report.problems.push({ file, message });

  // --- Before anything is written -------------------------------------------------------------
  // Who may run it: someone who manages jobs. Asked of the host by a dry run that names nobody,
  // which it refuses for that reason alone when the account is allowed.
  try {
    await host.call("x.jobs.importJob", { key: "may-i", title: "may-i", dryRun: true });
  } catch (error) {
    const { code } = refusalOf(error);
    if (code === "forbidden" || code === "unknown_operation" || code === "not_found") {
      stop(
        "the host",
        code === "forbidden"
          ? "your account may not bring jobs in: it needs to manage jobs (jobs:manage)"
          : "this business does not have Jobs",
      );
      return report;
    }
  }

  // Types of work by name: those on file, and those work-types.csv adds.
  const typeIds = new Map<string, string | null>();
  const typeOnFile = async (name: string) => {
    const found = await host.call<Listed>("record.list", {
      object: VISIT_TYPE,
      filter: { field: "name", op: "eq", value: name },
      limit: 1,
    });
    return found.items[0]?.id ?? null;
  };
  for (const type of folder.workTypes) {
    typeIds.set(type.name.toLowerCase(), await typeOnFile(type.name));
  }
  const typeOf = async (name: string): Promise<string | null | undefined> => {
    const key = name.toLowerCase();
    if (typeIds.has(key)) return typeIds.get(key);
    const id = await typeOnFile(name);
    if (id) typeIds.set(key, id);
    return id ?? undefined;
  };
  for (const job of folder.jobs) {
    if (job.workType && (await typeOf(job.workType)) === undefined) {
      stop(
        at("jobs.csv", job.line),
        "work_type is not a type of work here, and work-types.csv does not add it",
      );
    }
  }
  const jobByKey = new Map(folder.jobs.map((job) => [job.key, job]));
  for (const visit of folder.visits) {
    const type = visit.workType ?? jobByKey.get(visit.jobKey)?.workType;
    if (visit.workType && (await typeOf(visit.workType)) === undefined) {
      stop(
        at("visits.csv", visit.line),
        "work_type is not a type of work here, and work-types.csv does not add it",
      );
    } else if (!type) {
      stop(at("visits.csv", visit.line), "no work_type here or on its job");
    }
  }

  // Staff and crews: set up before the run. An import makes no account and no crew.
  const staff = new Map<string, string>();
  for (const email of new Set(folder.visits.flatMap((v) => v.staffEmails))) {
    const found = await host.call<{ items: { id: string; email: string }[] }>("user.list", {
      filter: { field: "email", op: "eq", value: email },
    });
    const id = found.items.find((u) => u.email.toLowerCase() === email)?.id;
    if (id) staff.set(email, id);
  }
  const crews = new Map<string, string>();
  for (const name of new Set(folder.visits.flatMap((v) => (v.crew ? [v.crew] : [])))) {
    const found = await host.call<Listed>("record.list", {
      object: CREW,
      filter: { field: "name", op: "eq", value: name },
      limit: 1,
    });
    const id = found.items[0]?.id;
    if (id) crews.set(name, id);
  }
  for (const visit of folder.visits) {
    const missing = visit.staffEmails.filter((email) => !staff.has(email)).length;
    if (missing) {
      stop(
        at("visits.csv", visit.line),
        `${missing === 1 ? "1 of its staff_emails has" : `${missing} of its staff_emails have`} no staff account: invite them first (an import makes no account)`,
      );
    }
    if (visit.crew && !crews.has(visit.crew)) {
      stop(
        at("visits.csv", visit.line),
        "crew is not a crew here: make it first (an import makes no crew)",
      );
    }
  }
  if (folder.parts.length) {
    try {
      await host.call<Listed>("record.list", { object: PART, limit: 1 });
    } catch {
      stop("parts.csv", "this business does not have Stock: take the file out, or add Stock first");
    }
  }
  if (report.problems.length) return report;

  // --- One pass over every file: a dry run, or the writes ---------------------------------------
  const pass = async (dryRun: boolean): Promise<TradeRow[]> => {
    const rows: TradeRow[] = [];
    const say = (file: TradeFile, line: number, outcome: TradeOutcome, reason?: string) =>
      rows.push({ file, line, outcome, ...(reason ? { reason } : {}) });
    const skipped = (file: TradeFile, line: number, what: string, parent: Parent) =>
      say(file, line, "skipped", `its ${what} (${parent.at}) was not brought in`);

    // Types of work: one of that name is used, else one is added.
    for (const type of folder.workTypes) {
      const key = type.name.toLowerCase();
      if (typeIds.get(key)) {
        say("work-types.csv", type.line, "unchanged");
        continue;
      }
      if (dryRun) {
        say("work-types.csv", type.line, "new");
        continue;
      }
      try {
        const made = await host.call<{ id: string }>("record.create", {
          object: VISIT_TYPE,
          values: {
            name: type.name,
            defaultMinutes: type.minutes ?? 60,
            ...(type.pricing ? { pricing: type.pricing } : {}),
          },
        });
        typeIds.set(key, made.id);
        say("work-types.csv", type.line, "new");
      } catch (error) {
        say("work-types.csv", type.line, "refused", refusalWords(error));
      }
    }

    // People and businesses through their door (ADR 1760).
    const door = async <R extends { key: string; line: number }>(
      file: TradeFile,
      operation: "organisation.import" | "person.import",
      list: "organisations" | "people",
      items: R[],
      values: (row: R) => Record<string, unknown>,
    ): Promise<Map<string, Parent>> => {
      const parents = new Map<string, Parent>();
      for (const part of chunks(items, IMPORT_BATCH)) {
        let results: DoorResult[];
        try {
          results = (
            await host.call<{ results: DoorResult[] }>(operation, {
              [list]: part.map(values),
              dryRun,
            })
          ).results;
        } catch (error) {
          for (const row of part) {
            say(file, row.line, "refused", refusalWords(error));
            parents.set(row.key, { id: null, ok: false, at: at(file, row.line) });
          }
          continue;
        }
        for (const row of part) {
          const result = results.find((r) => r.key === row.key);
          const where = at(file, row.line);
          if (!result) {
            say(file, row.line, "refused", "the host gave no answer for it");
            parents.set(row.key, { id: null, ok: false, at: where });
            continue;
          }
          const ids = (result.matches ?? []).map((m) => m.id).join(", ");
          const fields = result.fields.join(", ");
          switch (result.outcome) {
            case "created":
              say(file, row.line, "new");
              break;
            case "updated":
              say(file, row.line, "updated", fields);
              break;
            case "unchanged":
              say(file, row.line, "unchanged");
              break;
            case "on_file":
              say(file, row.line, "on_file", `already on file (${result.id}), left as they are`);
              break;
            case "possible_duplicate":
              say(
                file,
                row.line,
                "may_be_on_file",
                `may already be on file as ${ids}: set same_as to new, or to that id`,
              );
              break;
            case "conflict":
              say(
                file,
                row.line,
                "conflict",
                fields
                  ? `changed here since it was brought in: ${fields}`
                  : "deleted or merged here",
              );
              break;
            default:
              // The door's own words for a row it refuses name fields, never values.
              say(file, row.line, "refused", result.problems.join("; ") || "not valid");
          }
          // A conflict still stands for its record: what belongs to it goes on.
          const ok =
            result.outcome !== "possible_duplicate" &&
            result.outcome !== "invalid" &&
            !(result.outcome === "conflict" && !fields);
          parents.set(row.key, { id: ok ? result.id : null, ok, at: where });
        }
      }
      return parents;
    };

    const businesses = await door(
      "businesses.csv",
      "organisation.import",
      "organisations",
      folder.businesses,
      (b) => ({
        key: b.key,
        name: b.name,
        tags: b.kind ? [b.kind] : [],
        // An organisation has no email or phone of its own: kept in its notes.
        ...(b.email || b.phone
          ? {
              description: [b.email ? `Email: ${b.email}` : "", b.phone ? `Phone: ${b.phone}` : ""]
                .filter(Boolean)
                .join("\n"),
            }
          : {}),
        ...(b.sameAs ? { sameAs: b.sameAs } : {}),
      }),
    );

    const ready = folder.customers.filter((c) => {
      const business = c.businessKey ? businesses.get(c.businessKey) : undefined;
      if (business && !business.ok) {
        skipped("customers.csv", c.line, "business", business);
        return false;
      }
      return true;
    });
    const customers = await door("customers.csv", "person.import", "people", ready, (c) => ({
      key: c.key,
      givenName: c.firstName,
      ...(c.lastName ? { familyName: c.lastName } : {}),
      emails: c.email ? [c.email] : [],
      phones: c.mobile ? [c.mobile] : [],
      ...(c.notes ? { description: c.notes } : {}),
      tags: c.tags,
      ...(c.businessKey ? { organisationKey: c.businessKey } : {}),
      ...(c.sameAs ? { sameAs: c.sameAs } : {}),
    }));
    for (const c of folder.customers) {
      if (!customers.has(c.key)) {
        customers.set(c.key, { id: null, ok: false, at: at("customers.csv", c.line) });
      }
    }

    // Sites and parts: records by key (ADR 0470).
    const records = async <R extends { key: string; line: number }>(
      file: TradeFile,
      object: string,
      items: R[],
      values: (row: R) => Record<string, unknown>,
    ): Promise<Map<string, Parent>> => {
      const parents = new Map<string, Parent>();
      for (const part of chunks(items, IMPORT_BATCH)) {
        let results: DoorResult[];
        try {
          results = (
            await host.call<{ results: DoorResult[] }>("record.import", {
              object,
              records: part.map((row) => ({ key: row.key, values: values(row) })),
              dryRun,
              checkReferences: true,
            })
          ).results;
        } catch (error) {
          for (const row of part) {
            say(file, row.line, "refused", refusalWords(error));
            parents.set(row.key, { id: null, ok: false, at: at(file, row.line) });
          }
          continue;
        }
        for (const row of part) {
          const result = results.find((r) => r.key === row.key);
          const fields = result?.fields.join(", ") ?? "";
          const where = at(file, row.line);
          if (!result || result.outcome === "invalid") {
            // Its words can repeat a value: the fields are enough.
            say(file, row.line, "refused", fields ? `not valid: ${fields}` : "not valid");
            parents.set(row.key, { id: null, ok: false, at: where });
            continue;
          }
          if (result.outcome === "created") say(file, row.line, "new");
          else if (result.outcome === "updated") say(file, row.line, "updated", fields);
          else if (result.outcome === "conflict") {
            say(file, row.line, "conflict", `changed here since it was brought in: ${fields}`);
          } else say(file, row.line, "unchanged");
          parents.set(row.key, { id: result.id, ok: true, at: where });
        }
      }
      return parents;
    };

    const siteRows = folder.sites.filter((s) => {
      const customer = s.customerKey ? customers.get(s.customerKey) : undefined;
      if (customer && !customer.ok) {
        skipped("sites.csv", s.line, "customer", customer);
        return false;
      }
      return true;
    });
    const sites = await records("sites.csv", SITE, siteRows, (s) => {
      // In a dry run a customer the run would make has no id yet: the site is asked without them.
      const customer = s.customerKey ? customers.get(s.customerKey)?.id : null;
      return {
        name: s.name ?? s.line1,
        line1: s.line1,
        ...(s.line2 ? { line2: s.line2 } : {}),
        ...(s.suburb ? { suburb: s.suburb } : {}),
        ...(s.region ? { region: s.region } : {}),
        ...(s.postcode ? { postcode: s.postcode } : {}),
        ...(s.country ? { country: s.country } : {}),
        ...(s.hazards ? { hazards: s.hazards } : {}),
        ...(customer ? { customer } : {}),
      };
    });
    for (const s of folder.sites) {
      if (!sites.has(s.key)) sites.set(s.key, { id: null, ok: false, at: at("sites.csv", s.line) });
    }

    // Jobs, one at a time: each is the office's from the moment it is booked or moved on.
    const jobs = new Map<string, Parent>();
    for (const job of folder.jobs) {
      const where = at("jobs.csv", job.line);
      const parents = [
        ["customer", job.customerKey ? customers.get(job.customerKey) : undefined],
        ["business", job.businessKey ? businesses.get(job.businessKey) : undefined],
        ["site", job.siteKey ? sites.get(job.siteKey) : undefined],
      ] as const;
      const lost = parents.find(([, parent]) => parent && !parent.ok);
      if (lost?.[1]) {
        skipped("jobs.csv", job.line, lost[0], lost[1]);
        jobs.set(job.key, { id: null, ok: false, at: where });
        continue;
      }
      const type = job.workType ? typeIds.get(job.workType.toLowerCase()) : undefined;
      // In a dry run, something this run would make has no id yet, so the host cannot be asked
      // about the job whole: it is new unless a job of that key is here already.
      if (parents.some(([, parent]) => parent && !parent.id) || type === null) {
        const there = await host.call<Listed>("record.list", {
          object: JOB,
          filter: { field: "requestKey", op: "eq", value: `import:${job.key}` },
          limit: 1,
        });
        const id = there.items[0]?.id ?? null;
        say("jobs.csv", job.line, id ? "updated" : "new");
        jobs.set(job.key, { id, ok: true, at: where });
        continue;
      }
      try {
        const answer = await host.call<{
          jobId: string | null;
          outcome: "created" | "updated" | "unchanged" | "left" | "conflict";
          fields: string[];
          reason: string | null;
        }>("x.jobs.importJob", {
          key: job.key,
          title: job.title,
          ...(job.customerKey ? { customerId: customers.get(job.customerKey)?.id } : {}),
          ...(job.businessKey ? { organisationId: businesses.get(job.businessKey)?.id } : {}),
          ...(job.siteKey ? { siteId: sites.get(job.siteKey)?.id } : {}),
          ...(type ? { workTypeId: type } : {}),
          ...(job.pricing ? { pricing: job.pricing } : {}),
          urgent: job.urgent,
          ...(job.description ? { description: job.description } : {}),
          ...(job.orderNumber ? { orderNumber: job.orderNumber } : {}),
          dryRun,
        });
        const fields = answer.fields.join(", ");
        if (answer.outcome === "created") say("jobs.csv", job.line, "new");
        else if (answer.outcome === "updated") say("jobs.csv", job.line, "updated", fields);
        else if (answer.outcome === "unchanged") say("jobs.csv", job.line, "unchanged");
        else if (answer.outcome === "conflict") {
          say("jobs.csv", job.line, "conflict", `changed here since it was brought in: ${fields}`);
        } else {
          say(
            "jobs.csv",
            job.line,
            "left",
            `${answer.reason === "has_visit" ? "booked here already" : "moved on a stage here"}, so the file's change is not taken: ${fields}`,
          );
        }
        jobs.set(job.key, { id: answer.jobId, ok: true, at: where });
      } catch (error) {
        say("jobs.csv", job.line, "refused", refusalWords(error));
        jobs.set(job.key, { id: null, ok: false, at: where });
      }
    }

    // Visits already booked for later: booked as the Schedule books, and never changed afterwards.
    for (const visit of folder.visits) {
      const job = jobs.get(visit.jobKey);
      if (!job?.ok) {
        skipped("visits.csv", visit.line, "job", job ?? { id: null, ok: false, at: "jobs.csv" });
        continue;
      }
      const typeName = visit.workType ?? jobByKey.get(visit.jobKey)?.workType ?? "";
      const type = typeIds.get(typeName.toLowerCase());
      if (!job.id || !type) {
        // A dry run of a visit whose job or type of work this run would make: the host cannot be
        // asked. A day already gone is left out whatever the zone.
        if (Date.parse(`${visit.date}T${visit.start}:00Z`) < now() - 14 * 3_600_000) {
          say(
            "visits.csv",
            visit.line,
            "left",
            "it starts before now, so it stays in the old system",
          );
        } else {
          say("visits.csv", visit.line, "new", "checked against the schedule when it is written");
        }
        continue;
      }
      try {
        const answer = await host.call<{
          outcome: "created" | "unchanged" | "left";
          notWorking: string[];
        }>("x.jobs.importVisit", {
          key: visit.key,
          jobId: job.id,
          visitTypeId: type,
          date: visit.date,
          start: visit.start,
          ...(visit.minutes ? { minutes: visit.minutes } : {}),
          ...(visit.window ? { arrivalWindow: visit.window } : {}),
          ...(visit.notes ? { crewNotes: visit.notes } : {}),
          crew: visit.staffEmails.map((email) => ({ staffId: staff.get(email) })),
          ...(visit.crew ? { crewTeamId: crews.get(visit.crew) } : {}),
          dryRun,
        });
        const off = answer.notWorking.length;
        if (answer.outcome === "created") {
          say(
            "visits.csv",
            visit.line,
            "new",
            off
              ? `${off} of the crew ${off === 1 ? "does" : "do"} not work that day and ${off === 1 ? "is" : "are"} left off`
              : undefined,
          );
        } else if (answer.outcome === "unchanged") say("visits.csv", visit.line, "unchanged");
        else {
          say(
            "visits.csv",
            visit.line,
            "left",
            "moved, cancelled or done here, or its time in the file changed: a visit brought in is moved on the Schedule",
          );
        }
      } catch (error) {
        const words = refusalWords(error, true);
        say(
          "visits.csv",
          visit.line,
          refusalOf(error).rule === "in_the_past" ? "left" : "refused",
          refusalOf(error).rule === "in_the_past"
            ? "it starts before now, so it stays in the old system"
            : `${words}: its job waits in Book a visit`,
        );
      }
    }

    await records("parts.csv", PART, folder.parts, (p) => ({
      name: p.name,
      ...(p.code ? { code: p.code } : {}),
      ...(p.unit ? { unit: p.unit } : {}),
    }));
    // In the order of the files, each in the order of its lines, whenever a row was answered.
    const place = (row: TradeRow) => TRADE_FILES.indexOf(row.file);
    return rows.sort((a, b) => place(a) - place(b) || a.line - b.line);
  };

  options.progress?.("Asking the host what each row would do.");
  report.rows = await pass(true);
  if (options.apply) {
    options.progress?.("Writing.");
    report.rows = await pass(false);
  }
  return report;
}

const WORDS: Record<TradeOutcome, string> = {
  new: "new",
  updated: "updated",
  unchanged: "unchanged",
  on_file: "already on file",
  may_be_on_file: "may already be on file",
  conflict: "changed here (left as they are)",
  left: "left",
  skipped: "skipped",
  refused: "refused",
};

/** The report as the command prints it: a count for each file, then each row that was left. */
export function tradeReportLines(report: TradeReport): string[] {
  const lines: string[] = [];
  for (const file of TRADE_FILES) {
    const rows = report.rows.filter((row) => row.file === file);
    if (!rows.length) continue;
    const counts = (Object.keys(WORDS) as TradeOutcome[])
      .map((outcome) => [outcome, rows.filter((row) => row.outcome === outcome).length] as const)
      .filter(([, n]) => n > 0)
      .map(([outcome, n]) => `${n} ${WORDS[outcome]}`);
    lines.push(`${file}: ${counts.join(", ")}`);
  }
  const listed = report.rows.filter(
    (row) => row.outcome !== "new" && row.outcome !== "unchanged" && row.reason,
  );
  const notes = report.rows.filter((row) => row.outcome === "new" && row.reason);
  for (const row of [...listed, ...notes]) {
    lines.push(`  ${row.file}:${row.line}: ${WORDS[row.outcome]}: ${row.reason}`);
  }
  if (!report.apply) lines.push("A dry run: nothing was written. Run it again with --apply.");
  else if (allThrough(report)) lines.push("Every row went through.");
  else lines.push("Some rows were left: each is listed above with its line.");
  return lines;
}
