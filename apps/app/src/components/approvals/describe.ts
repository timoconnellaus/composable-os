// Turns a pending action (operation + diff preview) into words a reviewer reads in the Approvals
// inbox: a title ("Update 38 people"), and per group of records the field changes as added,
// removed and changed lines, with labels from the field registry. Pure, so it is unit tested.
import {
  actionTitle,
  getObject,
  lowerFirst,
  noun,
  outboundTitle,
  type PreviewEntry,
} from "@composable-os/core/client";
import { diffValue } from "#/lib/format";

export {
  actionTitle,
  noun,
  OUTBOUND_OPERATION,
  outboundTitle,
  toolInputs,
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

/** A pending action's title, as every review screen gives it: its outbound item's, or its own. */
export function pendingActionTitle(
  action: {
    operation: string;
    preview: readonly PreviewEntry[];
    input?: unknown;
    bulkSize?: number;
    outbound?: Parameters<typeof outboundTitle>[0] | null;
  },
  objects?: ObjectLookup,
): string {
  return action.outbound
    ? outboundTitle(action.outbound)
    : actionTitle(action.operation, action.preview, action.input, action.bulkSize, (o, n) =>
        nounOf(o, n, objects),
      );
}

export type LineKind = "add" | "remove" | "change" | "note";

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
  const name = context.names?.get(value);
  if (name) return name;
  const kind = nounOf(to ?? objectOfPrefix(value.split("_")[0] ?? ""), 1, context.objects);
  const words = isProvisional(value) ? `new ${kind}` : kind;
  return `${/^[aeiou]/i.test(words) ? "an" : "a"} ${words}`;
}

function asList(value: unknown): string[] {
  if (!Array.isArray(value)) return isEmpty(value) ? [] : [diffValue(value)];
  return value.map((item) => diffValue([item]));
}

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
  delete: "Moved to Trash",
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
  const lines: DiffLine[] = [];
  const note = ACTION_NOTES[entry.action];
  if (note)
    lines.push({ kind: entry.action === "restore" ? "add" : "remove", label: "", text: note });
  for (const [field, raw] of Object.entries(entry.diff)) {
    if (field === "id" || field === "updatedAt" || field === "createdAt") continue;
    const before = readable(raw.before, context, target(field));
    const after = readable(raw.after, context, target(field));
    // A publish request's working-copy fingerprint (ADR 0480): checked on approval, not read.
    if (field === "draftFingerprint") continue;
    // Its read-again suggestion (ADR 0702) is the approver's choice, shown as its own control.
    if (field === "readAgain") continue;
    if (Array.isArray(before) || Array.isArray(after)) {
      const was = asList(before);
      const now = asList(after);
      const added = now.filter((v) => !was.includes(v));
      const removed = was.filter((v) => !now.includes(v));
      if (added.length) lines.push({ kind: "add", label: label(field), text: added.join(", ") });
      if (removed.length) {
        lines.push({ kind: "remove", label: label(field), text: removed.join(", ") });
      }
      continue;
    }
    if (isEmpty(before) && isEmpty(after)) continue;
    if (isEmpty(before)) lines.push({ kind: "add", label: label(field), text: diffValue(after) });
    else if (isEmpty(after)) {
      lines.push({ kind: "remove", label: label(field), text: diffValue(before) });
    } else {
      lines.push({
        kind: "change",
        label: label(field),
        text: diffValue(after),
        before: diffValue(before),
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
};

export function objectOfPrefix(prefix: string): string {
  return PREFIXES[prefix] ?? prefix;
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
