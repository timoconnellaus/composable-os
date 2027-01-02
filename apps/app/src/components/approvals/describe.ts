// Turns a pending action (operation + diff preview) into words a reviewer reads in the Approvals
// inbox: a title ("Update 38 people"), and per group of records the field changes as added,
// removed and changed lines, with labels from the field registry. Pure, so it is unit tested.
import { formatMajor } from "@composable-os/client";
import {
  actionTitle,
  FIELD_TYPE_REGISTRY,
  getObject,
  lowerFirst,
  mainRecordIds,
  noun,
  outboundTitle,
  type PreviewEntry,
} from "@composable-os/core/client";
import { diffValue, formatDate, formatDateTime, formatNumberIn, formatTextIn } from "#/lib/format";
import { formatMoney } from "#/lib/money";

export {
  actionTitle,
  noun,
  OUTBOUND_OPERATION,
  outboundTitle,
  toolOf,
  verbOf,
} from "@composable-os/core/client";
export type { PreviewEntry };

/**
 * What a review screen knows of an object beyond the browser's registry (which holds only the
 * core's): its label and its fields' labels, from `schema.objects`.
 */
export interface ObjectWords {
  label: string;
  plural?: string | null;
  fields: readonly {
    name: string;
    label: string;
    fieldType?: string | null;
    options?: Record<string, unknown> | null;
  }[];
}

/** Looks an object up by name, for its words. */
export type ObjectLookup = (object: string) => ObjectWords | undefined;

/** What a review screen reads a preview with: records' names by id, and objects' words. */
export interface PreviewContext {
  names?: ReadonlyMap<string, string>;
  objects?: ObjectLookup;
  /** The deployment's base currency (`useBaseCurrency`), for money fields. */
  currency?: string;
  /** What orders are in, for a call whose `amount` is in cents (`AMOUNT_IN_CENTS`). */
  cents?: string;
  /**
   * The fields an object's list row shows (`listRowFacts`), by object: a deletion shows only
   * these (COS-13). Absent, or none for its object: a deletion shows its name only.
   */
  listFacts?: (object: string) => readonly string[] | undefined;
}

/** The calls whose `amount` is money in the minor unit, as orders and credit keep it. */
export const AMOUNT_IN_CENTS: ReadonlySet<string> = new Set([
  "credit.give",
  "credit.takeBack",
  "order.recordPayment",
  "order.recordRefund",
  "order.refund",
  "order.refundAsCredit",
]);

/** What the formatter reads of a field: its type and options (the core's or an extension's). */
interface FieldWords {
  fieldType?: string | null;
  options?: object | null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MOMENT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/**
 * One field's value as its record page shows it, in text: money in its currency, dates and times
 * by the display helpers, a choice by its label, a checkbox as Yes or No (U14: never a raw date,
 * key or code). A value of a field the screen does not know reads as itself, a moment still as a
 * date.
 */
export function fieldText(
  field: FieldWords | undefined,
  value: unknown,
  context: PreviewContext = {},
): string {
  if (value === null || value === undefined || value === "") return diffValue(value);
  const type = (field?.fieldType ?? "") as keyof typeof FIELD_TYPE_REGISTRY;
  const kind = FIELD_TYPE_REGISTRY[type]?.widget.display;
  const options = (field?.options ?? {}) as Record<string, unknown>;
  if (kind === "currency" && typeof value === "number") {
    const base = context.currency ?? "USD";
    const currency = typeof options.currency === "string" ? options.currency : base;
    return formatMajor(value, currency, { among: [base] });
  }
  if ((kind === "number" || kind === "percent") && typeof value === "number") {
    const shown = formatNumberIn(options.format, value) ?? value.toLocaleString("en");
    return kind === "percent" && shown === value.toLocaleString("en") ? `${shown}%` : shown;
  }
  if (kind === "checkbox") return value ? "Yes" : "No";
  if ((kind === "select" || kind === "multiSelect") && typeof value === "string") {
    const choices = Array.isArray(options.choices)
      ? (options.choices as { value?: unknown; label?: unknown }[])
      : [];
    const choice = choices.find((c) => c.value === value);
    return typeof choice?.label === "string" ? choice.label : value;
  }
  if (typeof value === "string") {
    const shown = formatTextIn(options.format, value);
    if (shown !== null) return shown;
    if (kind === "date" || ISO_DATE_RE.test(value)) return formatDate(value);
    if (kind === "datetime" || ISO_MOMENT_RE.test(value)) return formatDateTime(value);
  }
  return diffValue(value);
}

/**
 * A record's kind in words ("variant", "3 people"): the core's own, else its object's label from
 * `objects`. Never the object's key.
 */
export function nounOf(object: string, count = 1, objects?: ObjectLookup): string {
  const info = getObject(object) ? undefined : objects?.(object);
  if (!info) return noun(object, count);
  return lowerFirst(count === 1 ? info.label : (info.plural ?? `${info.label}s`));
}

/**
 * A pending action's title, as every review screen gives it: its outbound item's, or its own.
 * Given `names`, a change of one record says which ("Delete variant Red cap, S", COS-13).
 */
export function pendingActionTitle(
  action: {
    operation: string;
    preview: readonly PreviewEntry[];
    input?: unknown;
    bulkSize?: number;
    outbound?: Parameters<typeof outboundTitle>[0] | null;
  },
  objects?: ObjectLookup,
  names?: ReadonlyMap<string, string>,
): string {
  if (action.outbound) return outboundTitle(action.outbound);
  const title = actionTitle(
    action.operation,
    action.preview,
    action.input,
    action.bulkSize,
    (o, n) => nounOf(o, n, objects),
  );
  const ids = action.preview.length
    ? mainRecordIds(action.operation, action.preview, action.input)
    : [];
  const name = ids.length === 1 && ids[0] ? names?.get(ids[0]) : undefined;
  return name ? `${title} ${name}` : title;
}

/** Whether the title names the action's one record, so its preview need not say it again. */
export function titleNamesRecord(
  action: { operation: string; preview: readonly PreviewEntry[]; input?: unknown },
  names: ReadonlyMap<string, string>,
): boolean {
  if (!action.preview.length) return false;
  const ids = mainRecordIds(action.operation, action.preview, action.input);
  return ids.length === 1 && Boolean(ids[0] && names.has(ids[0]));
}

/**
 * A change's risk in a reviewer's words, only where its title cannot say it (COS-13, U14): what
 * leaves the business, and a change to how the app is set up. Null for the rest: "Change 14
 * variants" and "Delete variant Red cap, S" already say what will happen. Never a risk class key.
 */
export function riskPhrase(action: {
  risk: string;
  operation: string;
  outbound?: {
    vendor: string;
    title?: string;
    actionKind: { tag: string; label: string } | null;
  } | null;
}): string | null {
  if (action.risk === "schema" || action.risk === "extension") {
    return "Changes how the app is set up";
  }
  if (action.risk !== "outbound") return null;
  if (action.operation === "quote.send") return "Sends an email";
  const out = action.outbound;
  const words = out
    ? `${out.vendor} ${out.actionKind?.tag ?? ""} ${out.actionKind?.label ?? ""} ${out.title ?? ""}`
    : action.operation;
  if (/refund/i.test(words)) return "Sends money back";
  if (/mail|outlook/i.test(words)) return "Sends an email";
  if (/message|slack|chat|text|sms|post/i.test(words)) return "Sends a message";
  return "Goes outside the business";
}

/** At most this many facts of a deleted record are shown: as many as a list row shows. */
const LIST_FACTS = 2;

/**
 * The fields an object's list row shows (COS-13): the columns of the first list its pack ships
 * (a person's own saved view is theirs, not the row the pack declared), the title left out, two
 * at most. None when the pack ships no list for it.
 */
export function listRowFacts(
  views: readonly { ownerId: string; spec: { type: string; columns?: readonly string[] } }[],
  titleField: string | null | undefined,
): string[] {
  const shipped = views.find((v) => v.ownerId.startsWith("extension:") && v.spec.type === "table");
  return (shipped?.spec.columns ?? [])
    .filter((c) => c !== titleField && c !== "name" && c !== "id")
    .slice(0, LIST_FACTS);
}

export type LineKind = "add" | "remove" | "change" | "note" | "fact";

export interface DiffLine {
  kind: LineKind;
  label: string;
  /** add/remove: the value(s); change: the new value; note: the text. */
  text: string;
  /** change only: the old value (omitted for bulk groups whose old values differ). */
  before?: string;
}

const isEmpty = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

/** A record id (`rec_01M8…`, `per_pending_01J…`): never shown to a person (U14). */
const RECORD_ID_RE = /^[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{26}$/;

export function isRecordId(value: unknown): value is string {
  return typeof value === "string" && RECORD_ID_RE.test(value);
}

/**
 * A value as a reviewer reads it: a record id becomes the record's name, else (a record the
 * reader can't see, or one not made yet) its kind ("an item", "a new item").
 */
function readable(value: unknown, context: PreviewContext, to?: string): unknown {
  if (Array.isArray(value)) return value.map((item) => readable(item, context, to));
  // A link written as its object and id (a task's or an activity's links).
  if (value && typeof value === "object") {
    const link = value as { object?: unknown; id?: unknown };
    if (typeof link.object === "string" && isRecordId(link.id)) {
      return readable(link.id, context, link.object);
    }
  }
  if (!isRecordId(value)) return value;
  return recordWords(value, context, to);
}

/** A record's reference in words: its name, else its kind ("a variant", "a new person"). */
function recordWords(id: string, context: PreviewContext, to?: string): string {
  const name = context.names?.get(id);
  if (name) return name;
  const kind = nounOf(to ?? objectOfPrefix(id.split("_")[0] ?? ""), 1, context.objects);
  const words = isProvisional(id) ? `new ${kind}` : kind;
  return `${/^[aeiou]/i.test(words) ? "an" : "a"} ${words}`;
}

/** An input key that holds record ids: `id`, `ids`, `record`, `leadId`, `recordIds`. */
const ID_KEY_RE = /^(?:ids?|records?|[a-z][a-zA-Z0-9]*Ids?)$/;

/** Whether `value` is an object's name (`person`, `shop.variant`), for this screen. */
function isObjectName(value: unknown, context: PreviewContext): value is string {
  return typeof value === "string" && Boolean(getObject(value) ?? context.objects?.(value));
}

/** The words of an object's name, capitalised: "Variant", "Person". */
function kindWords(object: string, context: PreviewContext, count = 1): string {
  const words = nounOf(object, count, context.objects);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** At most this many items of a list are spelled out; the rest are counted. */
const LIST_SHOWN = 10;

/**
 * One input value as text a reviewer reads: record ids named (or their kind), lists joined,
 * objects as "Label: value" pairs; never JSON, an id or an object's key (U14).
 */
function inputText(value: unknown, context: PreviewContext, ids = false, to?: string): string {
  if (value === null || value === undefined || value === "") return "None";
  if (Array.isArray(value)) {
    if (!value.length) return "None";
    const shown = value.slice(0, LIST_SHOWN).map((item) => inputText(item, context, ids, to));
    const more = value.length - shown.length;
    return more > 0
      ? `${shown.join(", ")} and ${more.toLocaleString("en")} more`
      : shown.join(", ");
  }
  if (typeof value === "string") {
    if (ids || isRecordId(value)) return recordWords(value, context, to);
    if (isObjectName(value, context)) return kindWords(value, context);
    return fieldText(undefined, value, context);
  }
  if (typeof value === "object") {
    if ((value as { $truncated?: unknown }).$truncated === true) return diffValue(value);
    // A link written as its object and id: the record, in words.
    const link = value as { object?: unknown; id?: unknown };
    if (
      isObjectName(link.object, context) &&
      typeof link.id === "string" &&
      Object.keys(value).every((key) => key === "object" || key === "id" || key === "title")
    ) {
      const title = (value as { title?: unknown }).title;
      return (
        context.names?.get(link.id) ??
        (typeof title === "string" && title.trim() ? title.trim() : undefined) ??
        recordWords(link.id, context, link.object)
      );
    }
    return inputRows(value as Record<string, unknown>, context)
      .map(({ name, value: text }) => `${name}: ${text}`)
      .join("; ");
  }
  return diffValue(value);
}

/** "leadId" → "Lead", "recordIds" → "Records", "dueAt" → "Due at". */
function inputLabel(key: string): string {
  const plain = key.replace(/Ids$/, "s").replace(/Id$/, "");
  return humanize(plain);
}

function inputRows(
  input: Record<string, unknown>,
  context: PreviewContext,
): { name: string; value: string }[] {
  // `{ object, id }` names one record (or `ids`, many): the object is the kind it is of, so it
  // labels the id and is not shown on its own.
  const object = isObjectName(input.object, context) ? input.object : undefined;
  const labelled = object ? Object.keys(input).filter((key) => ID_KEY_RE.test(key)) : [];
  const rows: { name: string; value: string }[] = [];
  for (const [key, value] of Object.entries(input)) {
    if (key === "object" && object) {
      if (!labelled.length) rows.push({ name: "Kind", value: kindWords(object, context) });
      continue;
    }
    const ids = ID_KEY_RE.test(key);
    const to = ids ? object : undefined;
    const name =
      object && labelled.includes(key) && (key === "id" || key === "record")
        ? kindWords(object, context)
        : object && labelled.includes(key) && (key === "ids" || key === "records")
          ? kindWords(object, context, 2)
          : key === "id" || key === "record"
            ? "Record"
            : inputLabel(key);
    const text =
      context.cents && key === "amount" && typeof value === "number"
        ? formatMoney(value, context.cents)
        : inputText(value, context, ids, to);
    rows.push({ name, value: text });
  }
  return rows;
}

/**
 * What a call will be run with, for the reviewer (a tool, or a call that runs on approval): one
 * line per input, in words. Each record is named as its page names it (`context.names`, from the
 * host), else by its kind; never by its id, and an object by its label, never its key (U14).
 */
export function readableInputs(
  input: unknown,
  context: PreviewContext = {},
): { name: string; value: string }[] {
  if (input === undefined || input === null) return [];
  if (typeof input !== "object" || Array.isArray(input)) {
    return [{ name: "Input", value: inputText(input, context) }];
  }
  return inputRows(input as Record<string, unknown>, context);
}

function asList(value: unknown, field?: FieldWords, context: PreviewContext = {}): string[] {
  if (!Array.isArray(value)) return isEmpty(value) ? [] : [fieldText(field, value, context)];
  return value.map((item) =>
    typeof item === "string" ? fieldText(field, item, context) : diffValue([item]),
  );
}

/**
 * Fields a reviewer does not read: the record's id, its bookkeeping times and who wrote it, and
 * when it went to Trash (the action's own line says that).
 */
const UNREAD_FIELDS = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "deletedAt",
  "deletedBy",
]);

/** A stock movement's kind (ADR 0680), as the line that says it. */
const STOCK_KINDS: Record<string, string> = {
  opening: "Opening stock",
  received: "Received",
  sold: "Sold",
  returned: "Returned",
  written_off: "Written off",
  counted: "Counted",
  adjusted: "Correction",
  used: "Used",
  moved_out: "Moved to another place",
  moved_in: "Moved from another place",
};

/** The record a stock movement is about (its `object` and `record`), if the entry is one. */
export function stockRecordOf(entry: PreviewEntry): { object: string; id: string } | null {
  if (entry.object !== "stock_movement") return null;
  const object = entry.diff.object?.after ?? entry.diff.object?.before;
  const id = entry.diff.record?.after ?? entry.diff.record?.before;
  return typeof object === "string" && typeof id === "string" ? { object, id } : null;
}

/** A stock movement in words: "Correction: +12", and its reason. */
function stockLines(entry: PreviewEntry): DiffLine[] {
  const after = (field: string) => entry.diff[field]?.after;
  const kind = after("kind");
  const quantity = after("quantity");
  const lines: DiffLine[] = [];
  if (typeof quantity === "number") {
    lines.push({
      kind: quantity < 0 ? "remove" : "add",
      label: STOCK_KINDS[String(kind)] ?? "Stock",
      text: `${quantity > 0 ? "+" : "−"}${Math.abs(quantity).toLocaleString("en")}`,
    });
  }
  for (const field of ["reason", "note"]) {
    const text = after(field);
    if (typeof text === "string" && text.trim()) {
      lines.push({ kind: "note", label: "Reason", text: text.trim() });
    }
  }
  return lines;
}

const ACTION_NOTES: Record<string, string> = {
  erase: "Erased permanently",
  restore: "Restored from Trash",
  reference: "Linked",
};

/** The field changes of one record as lines, record ids named (`context`). */
export function diffLines(entry: PreviewEntry, context: PreviewContext = {}): DiffLine[] {
  if (stockRecordOf(entry)) return stockLines(entry);
  const definition = getObject(entry.object) ?? context.objects?.(entry.object);
  const fieldOf = (field: string) => definition?.fields.find((f) => f.name === field);
  const label = (field: string) => fieldOf(field)?.label ?? humanize(field);
  const target = (field: string) => {
    const to = fieldOf(field)?.options?.to;
    return typeof to === "string" ? to : undefined;
  };
  // A deletion: its title names it; it shows only what its list row shows (COS-13).
  if (entry.action === "delete") {
    const facts: DiffLine[] = [];
    for (const field of context.listFacts?.(entry.object) ?? []) {
      const value = readable(entry.diff[field]?.before, context, target(field));
      if (isEmpty(value)) continue;
      const text = Array.isArray(value)
        ? asList(value, fieldOf(field), context).join(", ")
        : fieldText(fieldOf(field), value, context);
      facts.push({ kind: "fact", label: label(field), text });
    }
    return facts;
  }
  const lines: DiffLine[] = [];
  const note = ACTION_NOTES[entry.action];
  if (note)
    lines.push({ kind: entry.action === "restore" ? "add" : "remove", label: "", text: note });
  const text = (field: string, value: unknown) => fieldText(fieldOf(field), value, context);
  for (const [field, raw] of Object.entries(entry.diff)) {
    if (UNREAD_FIELDS.has(field)) continue;
    const before = readable(raw.before, context, target(field));
    const after = readable(raw.after, context, target(field));
    // A publish request's working-copy fingerprint (ADR 0480): checked on approval, not read.
    if (field === "draftFingerprint") continue;
    // Its read-again suggestion (ADR 0702) is the approver's choice, shown as its own control.
    if (field === "readAgain") continue;
    if (Array.isArray(before) || Array.isArray(after)) {
      const was = asList(before, fieldOf(field), context);
      const now = asList(after, fieldOf(field), context);
      const added = now.filter((v) => !was.includes(v));
      const removed = was.filter((v) => !now.includes(v));
      if (added.length) lines.push({ kind: "add", label: label(field), text: added.join(", ") });
      if (removed.length) {
        lines.push({ kind: "remove", label: label(field), text: removed.join(", ") });
      }
      continue;
    }
    if (isEmpty(before) && isEmpty(after)) continue;
    if (isEmpty(before)) lines.push({ kind: "add", label: label(field), text: text(field, after) });
    else if (isEmpty(after)) {
      lines.push({ kind: "remove", label: label(field), text: text(field, before) });
    } else {
      lines.push({
        kind: "change",
        label: label(field),
        text: text(field, after),
        before: text(field, before),
      });
    }
  }
  if (!lines.length && entry.action === "update") {
    lines.push({ kind: "note", label: "", text: "No field changes" });
  }
  return lines;
}

function humanize(field: string): string {
  const words = field.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface PreviewGroup {
  object: string;
  action: string;
  ids: string[];
  lines: DiffLine[];
  /** A stock movement's group: the record whose stock it changes, named in its place. */
  about?: { object: string; id: string };
}

/**
 * Groups records that change the same way (same object, action and resulting lines), so a bulk
 * update of 38 people reads as one change "on 38 records". Old values are dropped from a group's
 * change lines when its records had different ones.
 */
export function groupPreview(
  preview: readonly PreviewEntry[],
  context: PreviewContext = {},
): PreviewGroup[] {
  const groups = new Map<string, PreviewGroup & { befores: Set<string> }>();
  for (const entry of preview) {
    const lines = diffLines(entry, context);
    const about = stockRecordOf(entry);
    const key = JSON.stringify([
      entry.object,
      entry.action,
      about,
      lines.map((l) => [l.kind, l.label, l.text]),
    ]);
    const group = groups.get(key);
    const befores = JSON.stringify(lines.map((l) => l.before ?? null));
    if (group) {
      if (!group.ids.includes(entry.id)) group.ids.push(entry.id);
      group.befores.add(befores);
    } else {
      groups.set(key, {
        object: entry.object,
        action: entry.action,
        ids: [entry.id],
        lines,
        ...(about ? { about } : {}),
        befores: new Set([befores]),
      });
    }
  }
  return [...groups.values()].map(({ befores, ...group }) => ({
    ...group,
    lines: befores.size > 1 ? group.lines.map(({ before: _before, ...line }) => line) : group.lines,
  }));
}

/** Provisional ids (`per_pending_…`) belong to records that do not exist yet. */
export function isProvisional(id: string): boolean {
  return id.includes("_pending_");
}

/**
 * A record with no name to show, in words (U14: never its id): its kind, "new" when it is not
 * made yet. "Variant", "New person".
 */
export function unnamed(object: string, id: string, objects?: ObjectLookup): string {
  const kind = nounOf(object || objectOfPrefix(id.split("_")[0] ?? ""), 1, objects);
  const words = isProvisional(id) ? `new ${kind}` : kind;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const PREFIXES: Record<string, string> = {
  per: "person",
  org: "organisation",
  act: "activity",
  tsk: "task",
  aff: "affiliation",
  // An extension's record: its kind is not in its id.
  rec: "record",
};

export function objectOfPrefix(prefix: string): string {
  return PREFIXES[prefix] ?? prefix;
}

/**
 * The names a card shows: those it reads now, over those it read before. A record moved to Trash
 * by an approved deletion has no name when the set is read again (the host names only records the
 * reader can see), so the decided card keeps the one it showed (COS-13, Verify on PR #792).
 */
export function keepNames(
  kept: ReadonlyMap<string, string>,
  fresh: ReadonlyMap<string, string>,
): Map<string, string> {
  return new Map([...kept, ...fresh]);
}

/** A name for a record from its own diff (creates and renames carry one). */
export function nameFromDiff(entry: PreviewEntry): string | null {
  if (entry.object === "stock_movement") return null;
  for (const field of ["displayName", "name", "title", "subject"]) {
    const value = entry.diff[field];
    const name = value?.after ?? value?.before;
    if (typeof name === "string" && name.trim()) return name;
  }
  return null;
}

/** A set's counts in words: "3 changes · 1 needs review · 2 applied". */
export function countsLine(actions: readonly { status: string }[]): string {
  const count = (status: string) => actions.filter((a) => a.status === status).length;
  const total = actions.length;
  const parts = [`${total} change${total === 1 ? "" : "s"}`];
  const pending = count("pending");
  if (pending) parts.push(`${pending} need${pending === 1 ? "s" : ""} review`);
  for (const status of ["applied", "rejected", "failed", "skipped", "expired"]) {
    if (count(status)) parts.push(`${count(status)} ${status}`);
  }
  return parts.join(" · ");
}

/** The actions as a decision left them, before the set is read again: each result's status. */
export function afterDecision<A extends { id: string; status: string }>(
  actions: readonly A[],
  results: readonly DecisionResultItem[],
): A[] {
  const decided = new Map(results.map((r) => [r.actionId, r]));
  return actions.map((a) => {
    const result = decided.get(a.id);
    return result ? { ...a, status: result.status, statusReason: result.statusReason } : a;
  });
}

export interface DecisionResultItem {
  actionId: string;
  status: string;
  statusReason: string | null;
}

/** What a reviewer needs to hear after approving or rejecting. */
export function summariseDecision(
  decision: "approve" | "reject",
  results: readonly DecisionResultItem[],
  requested: readonly string[] | null,
): { headline: string; cascaded: number; problems: DecisionResultItem[] } {
  const count = (status: string) => results.filter((r) => r.status === status).length;
  const cascaded = results.filter(
    (r) =>
      r.status === "rejected" &&
      (r.statusReason?.startsWith("Rejected because an action it depends on") ||
        (requested !== null && !requested.includes(r.actionId))),
  ).length;
  const problems = results.filter((r) => r.status === "failed" || r.status === "skipped");
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (decision === "reject") {
    const direct = count("rejected") - cascaded;
    const headline =
      `Rejected ${plural(direct, "change")}.` +
      (cascaded
        ? ` Rejecting ${direct === 1 ? "this" : "these"} also rejected ${plural(cascaded, "dependent action")}.`
        : "");
    return { headline, cascaded, problems };
  }
  const parts = [`Applied ${plural(count("applied"), "change")}`];
  if (count("failed")) parts.push(`${count("failed")} failed`);
  if (count("skipped")) parts.push(`${count("skipped")} skipped`);
  return { headline: `${parts.join(", ")}.`, cascaded: 0, problems };
}

/**
 * A publish request's read-again suggestion (ADR 0702): true asks everyone who must read it to
 * confirm again, false is a small fix; null when the publish asks nobody.
 */
export function readAgainSuggestion(preview: readonly PreviewEntry[]): boolean | null {
  for (const entry of preview) {
    const after = entry.diff.readAgain?.after;
    if (typeof after === "boolean") return after;
  }
  return null;
}
