// The field-type registry for extension fields (ADR 0023): for every SDK field type, its SQLite
// storage, zod validation, filter semantics (and so its filter operators), CSV mapping and the UI
// widgets that display and edit it. Browser-safe: the UI renders widgets from `widget`.
import {
  documentMaxBytesOf,
  documentSchemaOf,
  type FieldManifest,
  type FieldTypeName,
  onStep,
  SLUG_RE,
  validateDocument,
} from "@composable-os/sdk";
import { z } from "zod";
import { isCountryCode } from "./places.ts";
import type { FieldType } from "./types.ts";

export type WidgetKind =
  | "text"
  | "textarea"
  | "number"
  | "currency"
  | "percent"
  | "date"
  | "datetime"
  | "checkbox"
  | "select"
  | "multiSelect"
  | "relation"
  | "user"
  | "email"
  | "phone"
  | "url"
  | "formula"
  | "document"
  | "richText"
  | "image"
  | "video"
  | "checklist"
  | "timezone"
  | "country";

/** The storage value of a field: what goes into its column. */
export type StoredValue = string | number | null;

export interface FieldTypeSpec {
  /** SQLite column type. Null: no column (formula fields are computed in the rec_* view). */
  storage: "TEXT" | "REAL" | "INTEGER" | null;
  /** How filters treat it (this picks the operators, see OPS_BY_TYPE). */
  filterType(field: FieldManifest): FieldType;
  /** Stored as a JSON array; filters match any element. */
  multi(field: FieldManifest): boolean;
  sortable(field: FieldManifest): boolean;
  /** Validates a value written by record operations (null clears it). */
  schema(field: FieldManifest): z.ZodType;
  /** Converts a validated value to its column value. */
  toStorage(value: unknown): StoredValue;
  /** Converts a column value back to the API value. */
  fromStorage(value: unknown): unknown;
  /** CSV mapping: parse a cell (empty → null) and format a value. */
  csv: { parse(cell: string, field: FieldManifest): unknown; format(value: unknown): string };
  widget: { display: WidgetKind; edit: WidgetKind | null };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Hours, minutes, seconds and offsets in range: a pattern that took any two digits let `T99:00`
// through, which no clock (nor the database's strftime) can read (stage 49 step 2 review).
const DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,9})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
/** An ISO 8601 instant a clock can read: the pattern, and a real day of its month (no 31 February). */
function isDatetime(value: string): boolean {
  if (!DATETIME_RE.test(value) || !Number.isFinite(Date.parse(value))) return false;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number) as [number, number, number];
  return m >= 1 && m <= 12 && d >= 1 && new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;
}

const nullable = (schema: z.ZodType) => schema.nullable();
/** The most a `text` field holds, in characters. */
export const TEXT_FIELD_MAX = 1000;
const text = (max: number) => z.string().max(max);
const identity = (value: unknown) => (value === undefined ? null : (value as StoredValue));
const jsonArray = {
  toStorage: (value: unknown) => (value == null ? null : JSON.stringify(value)),
  fromStorage: (value: unknown) =>
    typeof value === "string" ? (JSON.parse(value) as unknown[]) : value == null ? null : value,
};
const csvText = {
  parse: (cell: string) => (cell === "" ? null : cell),
  format: (value: unknown) => (value == null ? "" : String(value)),
};
const csvNumber = {
  parse: (cell: string) => {
    if (cell.trim() === "") return null;
    const n = Number(cell.replace(/[,$€£%\s]/g, ""));
    if (!Number.isFinite(n)) throw new Error(`"${cell}" is not a number`);
    return n;
  },
  format: (value: unknown) => (value == null ? "" : String(value)),
};
const csvList = {
  parse: (cell: string) =>
    cell.trim() === ""
      ? null
      : cell
          .split(";")
          .map((part) => part.trim())
          .filter(Boolean),
  format: (value: unknown) => (Array.isArray(value) ? value.map(String).join("; ") : ""),
};

const choices = (field: FieldManifest) => (field.options ?? []).map((o) => o.value);

/**
 * A document field's value: checked against the field's schema, every fault named by its path
 * from the document's root (ADR 0445). The same check runs wherever a value is validated: the
 * record operations, the CSV import, seeds, the host's own writes and the approval dry run.
 */
function documentValueSchema(field: FieldManifest): z.ZodType {
  // A richText field's schema is the platform's one (ADR 0440); a document's is its own.
  const schema = documentSchemaOf(field);
  const maxBytes = documentMaxBytesOf(field);
  return z.unknown().superRefine((value, ctx) => {
    if (value === null) return;
    if (!schema) {
      ctx.addIssue({ code: "custom", message: "This document field has no schema" });
      return;
    }
    const result = validateDocument(schema, value, maxBytes === undefined ? {} : { maxBytes });
    if (result.ok) return;
    for (const issue of result.issues) {
      ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
    }
  });
}

function textType(max: number, widget: WidgetKind, edit: WidgetKind, schema?: z.ZodType) {
  return {
    storage: "TEXT",
    filterType: () => "text",
    multi: () => false,
    sortable: () => widget !== "textarea",
    schema: () => nullable(schema ?? text(max)),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: widget, edit },
  } satisfies FieldTypeSpec;
}

const WEB_ADDRESS_WORDS = "Use a web address that starts with https:// or http://";

const CLOCK_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLOCK_TIME_WORDS = "a time of day as HH:MM, from 00:00 to 23:59";
/** A time of day as a text `timeOfDay` field holds it: `HH:MM`, 00:00 to 23:59 (COS-61). */
export function isClockTime(value: string): boolean {
  return CLOCK_TIME_RE.test(value);
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * A number field's CSV cell in its display format (ADR 0023, amended 2026-11-30): a time of day
 * as `HH:MM` (the end of the day as `24:00`), a weekday by its name; null for a plain number. The
 * import reads the same words back (`parseFormattedCell`).
 */
export function formattedCell(format: string | undefined, value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (format === "timeOfDay" || format === "timeOfDayEnd") {
    const m = Math.round(value);
    if (m < 0 || m > 1440) return null;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }
  if (format === "weekday") return WEEKDAYS[value - 1] ?? null;
  return null;
}

/** A CSV cell of a formatted number field: `HH:MM` or a weekday's name; null when neither. */
export function parseFormattedCell(format: string | undefined, cell: string): number | null {
  const text = cell.trim();
  if (format === "timeOfDay" || format === "timeOfDayEnd") {
    const match = /^(\d{1,2}):(\d{2})$/.exec(text);
    if (!match) return null;
    const minutes = Number(match[1]) * 60 + Number(match[2]);
    return Number(match[2]) < 60 && minutes <= 1440 ? minutes : null;
  }
  if (format === "weekday") {
    const day = WEEKDAYS.findIndex((d) => d.toLowerCase() === text.toLowerCase());
    return day >= 0 ? day + 1 : null;
  }
  return null;
}

function numberType(widget: WidgetKind) {
  return {
    storage: "REAL",
    filterType: () => "number",
    multi: () => false,
    sortable: () => true,
    // The field's bounds (stage 41): below `min`, above `max` or off `step` is refused.
    schema: (field: FieldManifest) => {
      let n = z.number().finite();
      if (field.min !== undefined) n = n.min(field.min, `At least ${field.min}`);
      if (field.max !== undefined) n = n.max(field.max, `At most ${field.max}`);
      const { step } = field;
      const from = field.min ?? 0;
      return nullable(
        step === undefined
          ? n
          : n.refine((v) => onStep(v, from, step), `In steps of ${step} from ${from}`),
      );
    },
    toStorage: identity,
    fromStorage: identity,
    // A time or a weekday reads as the export writes it ("09:30", "Monday"), or as a number.
    csv: {
      parse: (cell: string, field: FieldManifest) =>
        parseFormattedCell(field.format, cell) ?? csvNumber.parse(cell),
      format: csvNumber.format,
    },
    widget: { display: widget, edit: widget },
  } satisfies FieldTypeSpec;
}

/**
 * Whether `name` is an IANA time zone this runtime knows (ADR 0460): one of
 * `Intl.supportedValuesOf("timeZone")`, or `UTC`. Aliases the list leaves out are refused, so a
 * stored zone is always one every reader can format in.
 */
export function isTimeZoneName(name: string): boolean {
  if (name === "UTC") return true;
  zones ??= new Set(Intl.supportedValuesOf("timeZone"));
  return zones.has(name);
}
let zones: Set<string> | undefined;

/** A document-valued type (ADR 0445): stored as its JSON, read whole, never filtered. */
const documentType: FieldTypeSpec = {
  storage: "TEXT",
  filterType: () => "json",
  multi: () => false,
  sortable: () => false,
  schema: (field) => nullable(documentValueSchema(field)),
  toStorage: (value) => (value == null ? null : JSON.stringify(value)),
  fromStorage: (value) =>
    typeof value === "string" ? (JSON.parse(value) as unknown) : (value ?? null),
  csv: {
    parse: (cell) => {
      if (cell.trim() === "") return null;
      try {
        return JSON.parse(cell) as unknown;
      } catch {
        throw new Error("is not a JSON document");
      }
    },
    format: (value) => (value == null ? "" : JSON.stringify(value)),
  },
  widget: { display: "document", edit: null },
};

export const FIELD_TYPE_REGISTRY: Record<FieldTypeName, FieldTypeSpec> = {
  // A time zone (ADR 0460): text, but only a name from the runtime's list of zones, picked from
  // that list in the admin (ADR 0460, amended 2026-12-01).
  timezone: textType(
    64,
    "text",
    "timezone",
    z.string().refine(isTimeZoneName, "Not a time zone: use an IANA name such as Asia/Bangkok"),
  ),
  // A country (ADR 0023, amended 2026-12-01): its ISO 3166-1 alpha-2 code in capitals, picked by
  // its name in the admin.
  country: textType(
    2,
    "country",
    "country",
    z.string().refine(isCountryCode, "Not a country: use its two-letter ISO code, such as AU"),
  ),
  // A text holding a time of day as `HH:MM` (`timeOfDay`, COS-61: a recurring rule's start time)
  // takes only a real time, 00:00 to 23:59, from a form, the API, MCP or a CSV cell.
  text: {
    ...textType(TEXT_FIELD_MAX, "text", "text"),
    schema: (field) =>
      nullable(
        field.format === "timeOfDay"
          ? z.string().refine((v) => v === "" || isClockTime(v), CLOCK_TIME_WORDS)
          : text(TEXT_FIELD_MAX),
      ),
    csv: {
      parse: (cell, field) => {
        const value = csvText.parse(cell);
        if (field.format === "timeOfDay" && value !== null && !isClockTime(value)) {
          throw new Error(`"${cell}" is not a time: ${CLOCK_TIME_WORDS}`);
        }
        return value;
      },
      format: csvText.format,
    },
  },
  longText: textType(100_000, "textarea", "textarea"),
  email: textType(320, "email", "email", z.email().max(320)),
  phone: textType(64, "phone", "phone", z.string().regex(/^[+0-9 ().-]{3,64}$/)),
  // One people are sent to (`web`, ADR 2141) takes only a web address.
  url: {
    ...textType(2000, "url", "url"),
    schema: (field) =>
      nullable(
        field.format === "web"
          ? z.url({ protocol: /^https?$/, error: WEB_ADDRESS_WORDS }).max(2000)
          : z.url().max(2000),
      ),
  },
  number: numberType("number"),
  currency: numberType("currency"),
  percent: numberType("percent"),
  date: {
    storage: "TEXT",
    filterType: () => "date",
    multi: () => false,
    sortable: () => true,
    schema: () => nullable(z.string().regex(DATE_RE, "Expected YYYY-MM-DD")),
    toStorage: identity,
    fromStorage: identity,
    csv: {
      parse: (cell) => {
        if (cell.trim() === "") return null;
        if (!DATE_RE.test(cell.trim())) throw new Error(`"${cell}" is not a YYYY-MM-DD date`);
        return cell.trim();
      },
      format: csvText.format,
    },
    widget: { display: "date", edit: "date" },
  },
  datetime: {
    storage: "TEXT",
    filterType: () => "datetime",
    multi: () => false,
    sortable: () => true,
    schema: () => nullable(z.string().refine(isDatetime, "Expected an ISO-8601 timestamp")),
    toStorage: identity,
    fromStorage: identity,
    csv: {
      parse: (cell) => {
        if (cell.trim() === "") return null;
        const date = new Date(cell.trim());
        if (Number.isNaN(date.getTime())) throw new Error(`"${cell}" is not a timestamp`);
        return date.toISOString();
      },
      format: csvText.format,
    },
    widget: { display: "datetime", edit: "datetime" },
  },
  boolean: {
    storage: "INTEGER",
    filterType: () => "boolean",
    multi: () => false,
    sortable: () => true,
    schema: () => nullable(z.boolean()),
    toStorage: (value) => (value == null ? null : value ? 1 : 0),
    fromStorage: (value) => (value == null ? null : Boolean(value)),
    csv: {
      parse: (cell) => {
        const v = cell.trim().toLowerCase();
        if (v === "") return null;
        if (["true", "yes", "y", "1"].includes(v)) return true;
        if (["false", "no", "n", "0"].includes(v)) return false;
        throw new Error(`"${cell}" is not true or false`);
      },
      format: (value) => (value == null ? "" : value ? "true" : "false"),
    },
    widget: { display: "checkbox", edit: "checkbox" },
  },
  select: {
    storage: "TEXT",
    filterType: () => "enum",
    multi: () => false,
    sortable: () => true,
    schema: (field) => nullable(z.enum(choices(field) as [string, ...string[]])),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: "select", edit: "select" },
  },
  multiSelect: {
    storage: "TEXT",
    filterType: () => "enum",
    multi: () => true,
    sortable: () => false,
    schema: (field) => nullable(z.array(z.enum(choices(field) as [string, ...string[]])).max(200)),
    ...jsonArray,
    csv: csvList,
    widget: { display: "multiSelect", edit: "multiSelect" },
  },
  relation: {
    storage: "TEXT",
    filterType: () => "id",
    multi: (field) => field.many === true,
    sortable: (field) => field.many !== true,
    schema: (field) =>
      nullable(
        field.many ? z.array(z.string().min(1).max(64)).max(500) : z.string().min(1).max(64),
      ),
    toStorage: (value) =>
      value == null ? null : Array.isArray(value) ? JSON.stringify(value) : (value as string),
    fromStorage: (value) =>
      typeof value === "string" && value.startsWith("[") ? (JSON.parse(value) as unknown) : value,
    csv: {
      parse: (cell, field) => (field.many ? csvList.parse(cell) : csvText.parse(cell)),
      format: (value) => (Array.isArray(value) ? csvList.format(value) : csvText.format(value)),
    },
    widget: { display: "relation", edit: "relation" },
  },
  user: {
    storage: "TEXT",
    filterType: () => "id",
    multi: () => false,
    sortable: () => false,
    schema: () => nullable(z.string().min(1).max(64)),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: "user", edit: "user" },
  },
  // One JSON document checked against the field's schema (stage 41, ADR 0445). Not filtered or
  // sorted itself: its declared paths are columns of their own (schema.ts).
  document: documentType,
  // Rich text (stage 28, ADR 0440): a document with the platform's one schema, edited in the
  // admin with the rich text editor (stage 28, step 5).
  richText: { ...documentType, widget: { display: "richText", edit: "richText" } },
  // A picture from the media library (stage 28, ADR 0444): a document with the image schema.
  image: { ...documentType, widget: { display: "image", edit: "image" } },
  // A video from the media library (stage 42, ADR 0475): a document with the video schema.
  video: { ...documentType, widget: { display: "video", edit: "video" } },
  // A record's address (stage 28, ADR 0442). Unique among live records by an index the
  // reconciler makes; made from the title when left empty (records/slug.ts).
  slug: textType(
    120,
    "text",
    "text",
    z.string().max(120).regex(SLUG_RE, "Lowercase letters and digits in words joined by hyphens"),
  ),
  // A checklist template, by id (stage 45 step 4b, ADR 0650): an active one, checked on write.
  checklist: {
    storage: "TEXT",
    filterType: () => "id",
    multi: () => false,
    sortable: () => false,
    schema: () => nullable(z.string().min(1).max(64)),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: "checklist", edit: "checklist" },
  },
  // A record file (ADR 0834, amended 2026-12-16): an uploaded file's id, attached to the record
  // when written (records/record-files.ts). Not edited on the generic pages: a file is uploaded.
  file: {
    storage: "TEXT",
    filterType: () => "id",
    multi: () => false,
    sortable: () => false,
    schema: (field) =>
      nullable(
        field.members
          ? z
              .string()
              .regex(
                /^mfl_[A-Za-z0-9]{1,60}$/,
                "A customer's file's id (mfl_…), from POST /api/v1/photos",
              )
          : z
              .string()
              .regex(/^fil_[A-Za-z0-9]{1,60}$/, "A record file's id (fil_…), from POST /api/files"),
      ),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: "text", edit: null },
  },
  formula: {
    storage: null,
    // Replaced by the formula's result type when the registry is built.
    filterType: () => "text",
    multi: () => false,
    sortable: () => true,
    schema: () => z.never(),
    toStorage: identity,
    fromStorage: identity,
    csv: csvText,
    widget: { display: "formula", edit: null },
  },
};

/** The filter type a formula result maps to. */
export function formulaFilterType(resultType: string): FieldType {
  switch (resultType) {
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    default:
      return "text";
  }
}

/** Converts a formula's stored value (booleans are 0/1) to its API value. */
export function formulaFromStorage(resultType: string | undefined, value: unknown): unknown {
  if (resultType === "boolean") return value == null ? null : Boolean(value);
  return value ?? null;
}
