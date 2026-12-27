// Message blanks (stage 104 piece S3, ADR 1471): the places in a message a person writes that the
// host fills from a record ("your visit on {day of the visit}"). The pack that owns the record
// declares them, each a field of the record read as routine mail reads a field slot
// (`RoutineFieldSlot`): the same formats, the same paths, the same refused field types. The host
// reads the value as the person writing, checks it and puts it in; no pack code runs for it, and
// nothing a screen or a caller passes becomes a blank's value.
//
// This module is the contract's part: the declaration's shape, its checks, and the pure rules the
// host and a screen share (how a blank is written in a text, how its value is written).
import { z } from "zod";
import {
  formatMoment,
  formatMoney,
  type RoutineFieldSlot,
  routineFieldSlotIssues,
  routinePathType,
  unroutineText,
} from "./routine-mail.ts";

/** Most blanks one object declares. */
export const MESSAGE_BLANKS_MAX = 24;

/** The host's own details (stage 98, ADR 1320 decision 14): a blank may not take one's words. */
export const HOST_TEXT_DETAILS = [
  "first name",
  "business name",
  "my first name",
  "booking link",
] as const;

/** A blank: a field of the record, and the words a person picks it by. */
export interface MessageBlankSpec
  extends Pick<RoutineFieldSlot, "field" | "format" | "zone" | "currency" | "year" | "max"> {
  /**
   * What it holds, for the person writing: "Day of the visit". Letters and spaces, at most 40.
   * In a text it is written in braces in lower case (`{day of the visit}`), as the host's own
   * details are (`{first name}`), so it is unique among the object's blanks.
   */
  label: string;
}

/** The blanks of one of this extension's objects. */
export interface MessageBlanksObjectSpec {
  /** The heading the blanks are offered under: "The visit". Default: the object's label. */
  label?: string;
  /**
   * The relation naming the Person a record belongs to, as a path through this extension's own
   * objects (`job.customer`). Default: the object's customer field. A message about a record is
   * filled only when it goes to that Person, or to a party in one of `parties`.
   */
  person?: string;
  /**
   * Party roles the object declares (ADR 1141) whose people may also be sent a message about the
   * record: a job's tenant. Left out, only the record's own Person.
   */
  parties?: readonly string[];
  /**
   * The states of the object in which nothing more is sent about a record by itself: a service the
   * office marked as not needed. A follow-up lined up for the record is not sent once it is in one
   * of them, or in the Trash, whether or not its words hold a blank, and no follow-up task about it is
   * made. A person may still write.
   */
  over?: readonly string[];
  blanks: Record<string, MessageBlankSpec>;
}

const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const LABEL = /^[A-Za-z][A-Za-z ]{0,39}$/;

export const messageBlankSchema = z
  .object({
    label: z.string().min(1).max(40),
    field: z.string().min(1).max(120),
    format: z.enum(["text", "datetime", "time", "date", "money", "count"]).optional(),
    zone: z.string().min(1).max(120).optional(),
    currency: z.string().min(1).max(120).optional(),
    year: z.boolean().optional(),
    max: z.number().int().min(1).max(300).optional(),
  })
  .strict();
export type MessageBlankManifest = z.infer<typeof messageBlankSchema>;

export const messageBlanksObjectSchema = z
  .object({
    label: z.string().min(1).max(60).optional(),
    person: z.string().min(1).max(120).optional(),
    parties: z.array(z.string().min(1).max(40)).max(10).optional(),
    over: z.array(z.string().min(1).max(64)).min(1).max(20).optional(),
    blanks: z.record(
      z.string().regex(NAME, "camelCase letters and digits, starting lowercase"),
      messageBlankSchema,
    ),
  })
  .strict();
export type MessageBlanksObjectManifest = z.infer<typeof messageBlanksObjectSchema>;

export const messageBlanksManifestSchema = z.record(
  z.string().min(1).max(30),
  messageBlanksObjectSchema,
);
export type MessageBlanksManifest = z.infer<typeof messageBlanksManifestSchema>;

/** How a blank is written in a text: its label in lower case, single spaces. */
export function messageBlankKey(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLowerCase();
}

interface CheckManifest {
  id: string;
  objects: Record<
    string,
    {
      fields: Record<string, { type: string; to?: string | undefined; many?: boolean | undefined }>;
      states?: { field: string } | undefined;
      customer?: { field: string } | undefined;
      parties?: { roles: readonly { value: string }[] } | undefined;
    }
  >;
  settings: Record<string, { type: string; personApproves?: boolean | undefined }>;
  permissions: { modules: readonly string[] };
  messageBlanks?: MessageBlanksManifest | undefined;
}

/** The contract's issues with a manifest's `messageBlanks`. */
export function messageBlankIssues(manifest: CheckManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const contract = (path: string, message: string) => issues.push({ path, message });
  for (const [objectName, declared] of Object.entries(manifest.messageBlanks ?? {})) {
    const base = `messageBlanks.${objectName}`;
    const object = manifest.objects[objectName];
    if (!object) {
      contract(base, `"${objectName}" is not an object of this extension`);
      continue;
    }
    const names = Object.keys(declared.blanks);
    if (!names.length) contract(`${base}.blanks`, "Declare at least one blank");
    if (names.length > MESSAGE_BLANKS_MAX) {
      contract(`${base}.blanks`, `At most ${MESSAGE_BLANKS_MAX} blanks on one object`);
    }
    // Who a record belongs to: without it no message about the record could be filled for anyone.
    const person = declared.person ?? object.customer?.field;
    if (!person) {
      if (!declared.parties?.length) {
        contract(
          `${base}.person`,
          "Name the relation that holds the Person a record belongs to, or the party roles",
        );
      }
    } else {
      const found = routinePathType(manifest, objectName, person);
      if ("problem" in found) contract(`${base}.person`, found.problem);
      else if (found.type !== "relation" || found.to !== "person") {
        contract(`${base}.person`, `"${person}" must be a relation to one person`);
      } else {
        const last = person.split(".").at(-1) as string;
        const holder = person.includes(".") ? undefined : object.fields[last];
        if (holder?.many)
          contract(`${base}.person`, `"${person}" must be a relation to one person`);
      }
    }
    const roles = new Set((object.parties?.roles ?? []).map((role) => role.value));
    (declared.parties ?? []).forEach((role, i) => {
      if (!roles.has(role)) {
        contract(`${base}.parties.${i}`, `"${role}" is not a party role ${objectName} declares`);
      }
    });
    const stateField = object.states ? object.fields[object.states.field] : undefined;
    const states = (
      (stateField as { options?: readonly (string | { value: string })[] } | undefined)?.options ??
      []
    ).map((option) => (typeof option === "string" ? option : option.value));
    (declared.over ?? []).forEach((state, i) => {
      if (!states.includes(state)) {
        contract(`${base}.over.${i}`, `"${state}" is not a state of ${objectName}`);
      }
    });
    const seen = new Map<string, string>();
    for (const [name, blank] of Object.entries(declared.blanks)) {
      const at = `${base}.blanks.${name}`;
      if (!LABEL.test(blank.label.trim())) {
        contract(
          `${at}.label`,
          "A label is letters and spaces, at most 40, starting with a letter",
        );
      }
      const key = messageBlankKey(blank.label);
      if ((HOST_TEXT_DETAILS as readonly string[]).includes(key)) {
        contract(`${at}.label`, `"${blank.label}" is one of the host's own details`);
      }
      const other = seen.get(key);
      if (other) contract(`${at}.label`, `"${blank.label}" is also the label of ${other}`);
      else seen.set(key, name);
      if (blank.format === "money" && !blank.currency) {
        contract(`${at}.currency`, "money needs currency");
      }
      for (const issue of routineFieldSlotIssues(manifest, objectName, blank)) {
        contract(`${at}.${issue.at}`, issue.message);
      }
    }
  }
  return issues;
}

/**
 * A blank's value as it is written in a message, from what the host read at its paths, or why it
 * cannot go in: empty, not a time or an amount, or words that are not routine (a link, an
 * address, a phone number, markup, a line break). Braces are refused too, so a value can never be
 * read as another blank.
 */
export function messageBlankValue(
  blank: MessageBlankSpec,
  read: { value: unknown; zone?: unknown; currency?: unknown },
): { value: string } | { problem: string } {
  const raw = read.value;
  if (raw === null || raw === undefined || raw === "") return { problem: "it is empty" };
  const format = blank.format ?? "text";
  let value: string | null;
  if (format === "text") value = String(raw).trim();
  else if (format === "money") {
    value = formatMoney(Number(raw), String(read.currency ?? ""));
    if (!value) return { problem: "it is not an amount" };
  } else if (format === "count") {
    const n = Number(raw);
    if (!Number.isInteger(n)) return { problem: "it is not a whole number" };
    value = String(n);
  } else {
    const zone =
      typeof read.zone === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(read.zone)
        ? read.zone
        : null;
    const moment = raw instanceof Date ? raw.toISOString() : String(raw);
    value = formatMoment(moment, zone, format, blank.year === true);
    if (!value) return { problem: "it is not a time" };
  }
  if (!value) return { problem: "it is empty" };
  if (/[{}]/.test(value)) return { problem: "it holds a brace" };
  const why = unroutineText(value, blank.max ?? 120);
  if (why) return { problem: why.startsWith("longer") ? `it is ${why}` : `it holds ${why}` };
  return { value };
}
