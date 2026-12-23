// The folder a trade business brings its customers and jobs in (stage 132 step 2, the spec's "The
// folder"): seven CSV files, each row with a key the old system gave it, a row naming another file's
// row by that key. This reads the files and checks all of it: every column, every value, every
// key another file names. It calls nothing on a host and writes nothing, so the import (step 3)
// and its tests run the same check before anyone signs in.
//
// A business's export holds real people. A problem therefore names its file and line
// (`sites.csv:14`) and what is wrong with which column, and never repeats what a cell holds: a
// report can be pasted anywhere without a name, a number or an address in it.
import { parseCsv } from "../courses-import/format.ts";

/** The files the folder may hold, in the order the import writes them. */
export const TRADE_FILES = [
  "work-types.csv",
  "businesses.csv",
  "customers.csv",
  "sites.csv",
  "jobs.csv",
  "visits.csv",
  "parts.csv",
] as const;
export type TradeFile = (typeof TRADE_FILES)[number];

/** The most rows one file may hold: a larger one is refused, never read in part. */
export const TRADE_ROWS_MAX = 5000;

export const BUSINESS_KINDS = [
  "agency",
  "strata",
  "builder",
  "insurer",
  "facilities",
  "other",
] as const;
export type BusinessKind = (typeof BUSINESS_KINDS)[number];

/** The ways a job is priced, as Jobs names them (`packs/jobs/trades.ts`). */
export const TRADE_PRICING = ["callout", "fixed", "quote"] as const;
export type TradePricing = (typeof TRADE_PRICING)[number];

export interface TradeProblem {
  /** The file, with the line where there is one: `sites.csv:14`. */
  file: string;
  message: string;
}

interface Row {
  line: number;
  key: string;
}
export interface WorkTypeRow {
  line: number;
  name: string;
  minutes?: number;
  pricing?: TradePricing;
}
export interface BusinessRow extends Row {
  name: string;
  kind?: BusinessKind;
  email?: string;
  phone?: string;
  /** As a customer's: `new`, or the id of the business on file. */
  sameAs?: string;
}
export interface CustomerRow extends Row {
  firstName: string;
  lastName?: string;
  mobile?: string;
  email?: string;
  businessKey?: string;
  notes?: string;
  tags: string[];
  /** The person's answer where the host said the customer may be on file: `new`, or their id. */
  sameAs?: string;
}
export interface SiteRow extends Row {
  customerKey?: string;
  line1: string;
  line2?: string;
  suburb?: string;
  region?: string;
  postcode?: string;
  country?: string;
  name?: string;
  hazards?: string;
}
export interface JobRow extends Row {
  title: string;
  customerKey?: string;
  businessKey?: string;
  siteKey?: string;
  workType?: string;
  pricing?: TradePricing;
  urgent: boolean;
  description?: string;
  orderNumber?: string;
}
export interface VisitRow extends Row {
  jobKey: string;
  /** The day, `2027-01-12`, in the business's time zone. */
  date: string;
  /** The start on the business's clock, `07:30`. */
  start: string;
  minutes?: number;
  workType?: string;
  staffEmails: string[];
  crew?: string;
  window?: string;
  notes?: string;
}
export interface PartRow extends Row {
  name: string;
  code?: string;
  unit?: string;
}

export interface TradeFolder {
  /** The files that were there, in the order they are written. */
  files: TradeFile[];
  workTypes: WorkTypeRow[];
  businesses: BusinessRow[];
  customers: CustomerRow[];
  sites: SiteRow[];
  jobs: JobRow[];
  visits: VisitRow[];
  parts: PartRow[];
  problems: TradeProblem[];
}

/** What each file's header may name, and which of those every row must fill. */
const COLUMNS: Record<TradeFile, { all: readonly string[]; required: readonly string[] }> = {
  "work-types.csv": { all: ["name", "minutes", "pricing"], required: ["name"] },
  "businesses.csv": {
    all: ["key", "name", "kind", "email", "phone", "same_as"],
    required: ["key", "name"],
  },
  "customers.csv": {
    all: [
      "key",
      "first_name",
      "last_name",
      "mobile",
      "email",
      "business_key",
      "notes",
      "tags",
      "same_as",
    ],
    required: ["key", "first_name"],
  },
  "sites.csv": {
    all: [
      "key",
      "customer_key",
      "line1",
      "line2",
      "suburb",
      "region",
      "postcode",
      "country",
      "name",
      "hazards",
    ],
    required: ["key", "line1"],
  },
  "jobs.csv": {
    all: [
      "key",
      "title",
      "customer_key",
      "business_key",
      "site_key",
      "work_type",
      "pricing",
      "urgent",
      "description",
      "order_number",
    ],
    required: ["key", "title"],
  },
  "visits.csv": {
    all: [
      "key",
      "job_key",
      "date",
      "start",
      "minutes",
      "work_type",
      "staff_emails",
      "crew",
      "window",
      "notes",
    ],
    required: ["key", "job_key", "date", "start"],
  },
  "parts.csv": { all: ["key", "name", "code", "unit"], required: ["key", "name"] },
};

/** The longest each column's text may be. */
const LENGTHS: Record<string, number> = {
  name: 200,
  first_name: 100,
  last_name: 100,
  notes: 5000,
  line1: 200,
  line2: 200,
  suburb: 100,
  region: 100,
  postcode: 20,
  hazards: 2000,
  title: 200,
  work_type: 200,
  description: 5000,
  order_number: 100,
  code: 100,
  unit: 40,
  crew: 200,
  window: 100,
};

const KEY = /^[A-Za-z0-9._:-]{1,200}$/;
// Loose on purpose: the host has the last word on an address. One @, a dot after it, no spaces.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+() .-]{6,30}$/;
const isPhone = (value: string) => PHONE.test(value) && value.replace(/\D/g, "").length >= 6;
const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);
const COUNTRY = /^[A-Za-z]{2}$/;
const SAME_AS = /^[A-Za-z0-9_-]{1,64}$/;

const isTradeFile = (name: string): name is TradeFile =>
  (TRADE_FILES as readonly string[]).includes(name);

/** A header cell as a column name: `First Name` and `first-name` are `first_name`. */
const columnName = (cell: string) =>
  cell
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

/**
 * The line a quote opens on and is never closed, or 0. Read as the shared reader reads quotes, so
 * a file it would fold into one long row is refused whole.
 */
function openQuoteLine(text: string): number {
  let quoted = false;
  let line = 1;
  let opened = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === "\n") line += 1;
    if (c !== '"') continue;
    if (quoted && text[i + 1] === '"') i += 1;
    else {
      quoted = !quoted;
      if (quoted) opened = line;
    }
  }
  return quoted ? opened : 0;
}

interface Table {
  /** Each row's cells by column name (trimmed), with its line. */
  rows: { line: number; cell: (column: string) => string }[];
}

/** A file's rows by column, or null when its header cannot be read. Adds what is wrong. */
function tableOf(name: TradeFile, text: string, problems: TradeProblem[]): Table | null {
  const open = openQuoteLine(text);
  if (open) {
    problems.push({
      file: `${name}:${open}`,
      message: 'a quote (") opens on this line and is never closed, so the file cannot be read',
    });
    return null;
  }
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  const header = table[0];
  if (!header) {
    problems.push({ file: name, message: "the file is empty" });
    return null;
  }
  const at = `${name}:${header.line}`;
  const { all, required } = COLUMNS[name];
  const names = header.cells.map(columnName);
  // A spreadsheet saves empty columns at the end as empty header cells: not columns.
  while (names.length && !names[names.length - 1]) names.pop();
  let bad = false;
  names.forEach((column, i) => {
    if (!column) {
      problems.push({ file: at, message: `column ${i + 1} of the header has no name` });
      bad = true;
    } else if (!all.includes(column)) {
      // By its place, never its words: a file saved without its header has a customer here.
      problems.push({
        file: at,
        message: `column ${i + 1} of the header is not a column of ${name} (its columns: ${all.join(", ")})`,
      });
      bad = true;
    } else if (names.indexOf(column) !== i) {
      problems.push({ file: at, message: `the header names ${column} twice` });
      bad = true;
    }
  });
  for (const column of required) {
    if (!names.includes(column)) {
      problems.push({ file: at, message: `the header must name ${column}` });
      bad = true;
    }
  }
  if (bad) return null;
  const body = table.slice(1);
  if (body.length > TRADE_ROWS_MAX) {
    problems.push({
      file: name,
      message: `${body.length} rows: a file holds at most ${TRADE_ROWS_MAX}. Split it and run each part`,
    });
    return null;
  }
  const rows: Table["rows"] = [];
  for (const { line, cells } of body) {
    if (cells.length > names.length && cells.slice(names.length).some((c) => c.trim() !== "")) {
      problems.push({
        file: `${name}:${line}`,
        message: `the row has ${cells.length} values and the header ${names.length} columns (a comma inside a value needs the value in quotes)`,
      });
      continue;
    }
    rows.push({
      line,
      cell: (column) => {
        const i = names.indexOf(column);
        return i < 0 ? "" : (cells[i] ?? "").trim();
      },
    });
  }
  return { rows };
}

/** The columns of a file that name another file's row by its key. */
const REFERENCES: Partial<Record<TradeFile, Record<string, TradeFile>>> = {
  "customers.csv": { business_key: "businesses.csv" },
  "sites.csv": { customer_key: "customers.csv" },
  "jobs.csv": {
    customer_key: "customers.csv",
    business_key: "businesses.csv",
    site_key: "sites.csv",
  },
  "visits.csv": { job_key: "jobs.csv" },
};

/** The keys a file holds as it was written; null when the folder does not hold the file. */
function keysIn(name: TradeFile, files: Readonly<Record<string, string>>): Set<string> | null {
  const text = files[name];
  if (text === undefined) return null;
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  const at = (table[0]?.cells ?? []).map(columnName).indexOf("key");
  return new Set(at < 0 ? [] : table.slice(1).map((row) => (row.cells[at] ?? "").trim()));
}

/** One file's rows read with `read`, each given a way to say what is wrong with it. */
function rowsOf<T>(
  name: TradeFile,
  files: Readonly<Record<string, string>>,
  problems: TradeProblem[],
  read: (
    cell: (column: string) => string,
    /** Says what is wrong; the row is then left out. */
    problem: (message: string) => void,
    /** A column's text, checked for its length; "" where empty. */
    text: (column: string) => string,
    line: number,
  ) => T | null,
): T[] {
  const text = files[name];
  if (text === undefined) return [];
  const table = tableOf(name, text, problems);
  if (!table) return [];
  const out: T[] = [];
  // The column a row is known by, and the line that first had each value of it. Every row is
  // counted, also one with something else wrong, so the same key twice is always said.
  const own = name === "work-types.csv" ? "name" : "key";
  const first = new Map<string, number>();
  const others = Object.entries(REFERENCES[name] ?? {}).map(
    ([column, to]) => [column, to, keysIn(to, files)] as const,
  );
  for (const row of table.rows) {
    let ok = true;
    const problem = (message: string) => {
      ok = false;
      problems.push({ file: `${name}:${row.line}`, message });
    };
    for (const column of COLUMNS[name].required) {
      if (!row.cell(column)) problem(`no ${column}`);
    }
    // A key is told apart by its case, as the host tells it; a work type's name is not.
    const mine = own === "name" ? row.cell(own).toLowerCase() : row.cell(own);
    if (mine) {
      const seen = first.get(mine);
      if (seen === undefined) first.set(mine, row.line);
      else problem(`the same ${own} as line ${seen}: each row has its own`);
    }
    // A row names another file's row by its key: the key must be in that file, looked up in the
    // file as it was written, so a row with something else wrong is still found by its key.
    for (const [column, to, keys] of others) {
      const key = row.cell(column);
      if (!key || !KEY.test(key)) continue;
      if (!keys) problem(`${column} names a row of ${to}, which is not in the folder`);
      else if (!keys.has(key)) problem(`${column} names a key ${to} does not have`);
    }
    const checked = (column: string) => {
      const value = row.cell(column);
      const max = LENGTHS[column];
      if (max && value.length > max) problem(`${column} is longer than ${max} characters`);
      return value;
    };
    const made = read(row.cell, problem, checked, row.line);
    if (ok && made) out.push(made);
  }
  return out;
}

/** A key, checked; "" where it is not one. */
function keyOf(value: string, column: string, problem: (message: string) => void): string {
  if (!value) return "";
  if (!KEY.test(value)) {
    problem(`${column} must be 1 to 200 letters, digits or . _ : -`);
    return "";
  }
  return value;
}

/** One of `options`, whatever its case; undefined where empty. */
function choice<T extends string>(
  value: string,
  column: string,
  options: readonly T[],
  problem: (message: string) => void,
): T | undefined {
  if (!value) return undefined;
  const found = options.find((o) => o === value.toLowerCase());
  if (!found) problem(`${column} must be one of: ${options.join(", ")}`);
  return found;
}

/** Leaves out what is empty, so a row holds only what the file gave. */
function filled<T extends object>(row: T): T {
  return Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== "" && value !== undefined),
  ) as T;
}

/**
 * Reads the folder's files (by name, their text) and checks them whole. Never throws: everything
 * wrong is in `problems`, each with its file and line. The rows are those with nothing wrong.
 */
export function readTradeFolder(files: Readonly<Record<string, string>>): TradeFolder {
  const problems: TradeProblem[] = [];
  // Counted, never named: a file's name can be a customer's.
  const others = Object.keys(files).filter((name) => !isTradeFile(name)).length;
  if (others) {
    problems.push({
      file: "the folder",
      message: `${others === 1 ? "1 file here is not one" : `${others} files here are not ones`} this import reads (it reads: ${TRADE_FILES.join(", ")})`,
    });
  }
  const present = TRADE_FILES.filter((name) => typeof files[name] === "string");
  if (!present.length) {
    problems.push({
      file: "the folder",
      message: `none of the files this import reads is here (${TRADE_FILES.join(", ")})`,
    });
  }

  const workTypes = rowsOf<WorkTypeRow>(
    "work-types.csv",
    files,
    problems,
    (cell, problem, text, line) => {
      const minutes = cell("minutes");
      const n = Number(minutes);
      if (minutes && !(/^\d{1,4}$/.test(minutes) && n >= 15 && n <= 1440)) {
        problem("minutes must be a whole number from 15 to 1440");
      }
      return filled({
        line,
        name: text("name"),
        minutes: minutes ? n : undefined,
        pricing: choice(cell("pricing"), "pricing", TRADE_PRICING, problem),
      });
    },
  );

  const sameAsOf = (value: string, problem: (message: string) => void) => {
    if (value && !SAME_AS.test(value)) problem("same_as must be new, or the id the report gave");
    return value.toLowerCase() === "new" ? "new" : value;
  };

  const businesses = rowsOf<BusinessRow>(
    "businesses.csv",
    files,
    problems,
    (cell, problem, text, line) => {
      const email = cell("email");
      if (email && !isEmail(email)) problem("email is not an email address");
      const phone = cell("phone");
      if (phone && !isPhone(phone)) problem("phone is not a phone number");
      return filled({
        sameAs: sameAsOf(cell("same_as"), problem),
        line,
        key: keyOf(cell("key"), "key", problem),
        name: text("name"),
        kind: choice(cell("kind"), "kind", BUSINESS_KINDS, problem),
        email: email.toLowerCase(),
        phone,
      });
    },
  );

  // An email is one person's on the host: the line that first had each.
  const emailLine = new Map<string, number>();
  const customers = rowsOf<CustomerRow>(
    "customers.csv",
    files,
    problems,
    (cell, problem, text, line) => {
      const mobile = cell("mobile");
      const email = cell("email");
      if (!mobile && !email) problem("no mobile and no email: a customer needs one of them");
      if (email && !isEmail(email)) problem("email is not an email address");
      else if (email) {
        const seen = emailLine.get(email.toLowerCase());
        if (seen === undefined) emailLine.set(email.toLowerCase(), line);
        else {
          problem(
            `the same email as line ${seen}: an email is one person's. Keep it on one row, and give the other a mobile`,
          );
        }
      }
      if (mobile && !isPhone(mobile)) {
        problem("mobile is not a phone number");
      }
      const tags = cell("tags")
        .split(";")
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (tags.length > 20) problem("tags holds more than 20");
      if (tags.some((tag) => tag.length > 50)) problem("a tag is longer than 50 characters");
      const sameAs = sameAsOf(cell("same_as"), problem);
      return {
        ...filled({
          line,
          key: keyOf(cell("key"), "key", problem),
          firstName: text("first_name"),
          lastName: text("last_name"),
          mobile,
          email: email.toLowerCase(),
          businessKey: keyOf(cell("business_key"), "business_key", problem),
          notes: text("notes"),
          sameAs,
        }),
        tags: [...new Set(tags)],
      };
    },
  );

  const sites = rowsOf<SiteRow>("sites.csv", files, problems, (cell, problem, text, line) => {
    const country = cell("country");
    if (country && !COUNTRY.test(country)) {
      problem("country must be a two-letter code (AU)");
    }
    return filled({
      line,
      key: keyOf(cell("key"), "key", problem),
      customerKey: keyOf(cell("customer_key"), "customer_key", problem),
      line1: text("line1"),
      line2: text("line2"),
      suburb: text("suburb"),
      region: text("region"),
      postcode: text("postcode"),
      country: country.toUpperCase(),
      name: text("name"),
      hazards: text("hazards"),
    });
  });

  const jobs = rowsOf<JobRow>("jobs.csv", files, problems, (cell, problem, text, line) => {
    const customerKey = keyOf(cell("customer_key"), "customer_key", problem);
    const businessKey = keyOf(cell("business_key"), "business_key", problem);
    if (!cell("customer_key") && !cell("business_key")) {
      problem("no customer_key and no business_key: a job is for one of them");
    }
    const orderNumber = text("order_number");
    if (orderNumber && !cell("business_key")) {
      problem("order_number needs business_key: a work order is the business's that sent it");
    }
    const urgent = cell("urgent").toLowerCase();
    if (urgent && urgent !== "yes" && urgent !== "no") problem("urgent must be yes or no");
    return {
      ...filled({
        line,
        key: keyOf(cell("key"), "key", problem),
        title: text("title"),
        customerKey,
        businessKey,
        siteKey: keyOf(cell("site_key"), "site_key", problem),
        workType: text("work_type"),
        pricing: choice(cell("pricing"), "pricing", TRADE_PRICING, problem),
        description: text("description"),
        orderNumber,
      }),
      urgent: urgent === "yes",
    };
  });

  // A visit's type of work is its own or its job's: what each job's row gives, as written.
  const jobTypes = new Map<string, string>();
  {
    const table = parseCsv((files["jobs.csv"] ?? "").replace(/^\uFEFF/, ""));
    const names = (table[0]?.cells ?? []).map(columnName);
    const [key, type] = [names.indexOf("key"), names.indexOf("work_type")];
    for (const row of table.slice(1)) {
      if (key >= 0) jobTypes.set((row.cells[key] ?? "").trim(), (row.cells[type] ?? "").trim());
    }
  }
  const visits = rowsOf<VisitRow>("visits.csv", files, problems, (cell, problem, text, line) => {
    const date = cell("date");
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const stamp = day ? Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : Number.NaN;
    // A day the calendar has: 30 February and month 13 are not.
    const real =
      Number.isFinite(stamp) &&
      Number(day?.[2]) <= 12 &&
      new Date(stamp).toISOString().slice(0, 10) === date;
    if (date && !real) problem("date must be a day written like 2027-01-12");
    const start = cell("start");
    const clock = /^(\d{1,2}):(\d{2})$/.exec(start);
    const onClock = clock && Number(clock[1]) < 24 && Number(clock[2]) < 60;
    if (start && !onClock) problem("start must be a time written like 07:30 or 14:00");
    const minutes = cell("minutes");
    const n = Number(minutes);
    if (minutes && !(/^\d{1,4}$/.test(minutes) && n >= 15 && n <= 1440)) {
      problem("minutes must be a whole number from 15 to 1440");
    }
    const staffEmails = [
      ...new Set(
        cell("staff_emails")
          .split(";")
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (staffEmails.some((email) => !isEmail(email))) {
      problem("staff_emails holds something that is not an email address");
    }
    if (staffEmails.length > 10) problem("staff_emails holds more than 10");
    const crew = text("crew");
    if (!staffEmails.length && !crew) {
      problem("no staff_emails and no crew: a visit names who goes");
    }
    const workType = text("work_type");
    const jobKey = keyOf(cell("job_key"), "job_key", problem);
    if (!workType && jobKey && jobTypes.has(jobKey) && !jobTypes.get(jobKey)) {
      problem("no work_type here or on its job: one of the two must give it");
    }
    const notes = cell("notes");
    if (notes.length > 2000) problem("notes is longer than 2000 characters");
    return {
      ...filled({
        line,
        key: keyOf(cell("key"), "key", problem),
        jobKey,
        date,
        start: onClock ? `${clock[1]?.padStart(2, "0")}:${clock[2]}` : start,
        minutes: minutes ? n : undefined,
        workType,
        crew,
        window: text("window"),
        notes,
      }),
      staffEmails,
    };
  });

  const parts = rowsOf<PartRow>("parts.csv", files, problems, (cell, problem, text, line) =>
    filled({
      line,
      key: keyOf(cell("key"), "key", problem),
      name: text("name"),
      code: text("code"),
      unit: text("unit"),
    }),
  );

  const order = (p: TradeProblem) => {
    const [file = "", line = "0"] = p.file.split(":");
    const at = (TRADE_FILES as readonly string[]).indexOf(file);
    return [at < 0 ? TRADE_FILES.length : at, Number(line) || 0] as const;
  };
  problems.sort((a, b) => {
    const [fa, la] = order(a);
    const [fb, lb] = order(b);
    return fa - fb || la - lb;
  });
  return {
    files: present,
    workTypes,
    businesses,
    customers,
    sites,
    jobs,
    visits,
    parts,
    problems,
  };
}

/** What the folder holds, a line a file: "customers.csv: 3 rows". */
export function tradeFolderLines(folder: TradeFolder): string[] {
  const count: Record<TradeFile, number> = {
    "work-types.csv": folder.workTypes.length,
    "businesses.csv": folder.businesses.length,
    "customers.csv": folder.customers.length,
    "sites.csv": folder.sites.length,
    "jobs.csv": folder.jobs.length,
    "visits.csv": folder.visits.length,
    "parts.csv": folder.parts.length,
  };
  return folder.files.map(
    (name) => `${name}: ${count[name]} ${count[name] === 1 ? "row" : "rows"}`,
  );
}

/** The problems as the command prints them: "sites.csv:14: no line1". */
export function tradeProblemLines(problems: readonly TradeProblem[]): string[] {
  return problems.map((p) => `${p.file}: ${p.message}`);
}
