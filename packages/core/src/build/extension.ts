// The builder's `extension` changes (stage 87 step 3, ADR 1090 Parts A, F and G): a business's own
// extension, written in its working copy, committed and checked by `build.extension`, recorded as
// one change, installed on the preview copy as it is made and on live at Publish with
// `extension.apply`, never queued (Publish is the review). Its reverse is the commit installed
// before it, or, for a new extension, disabling it. Going back never drops anything: a field the
// earlier commit lacks is hidden with its data (ADR 0024).
//
// A change's input is `{ id, commit, version }` (install that commit) or `{ id, disable: true }`
// (a reverse). The commit it installs over is read where it is applied (the copy's, or live's at
// Publish), never kept: a publish refreshes and replays on a fresh copy before live, so what it
// installs over is known there.
import type { CrmDb } from "@composable-os/db";
import type { ExtensionManifest } from "@composable-os/sdk";
import type { SchemaChange } from "../extensions/reconciler.ts";
import type { BuildUndo } from "../operation.ts";
import { parseJson } from "./draft.ts";

/** What an `extension` change installs, or (a reverse) disables. */
export type ExtensionChangeInput =
  | { id: string; commit: string; version: string }
  | { id: string; disable: true };

/** An extension as a database has it installed. */
export interface InstalledExtension {
  commit: string;
  version: string;
  status: string;
}

/** The change's input, or null when it is not one. */
export function extensionChangeInput(input: unknown): ExtensionChangeInput | null {
  const value = (typeof input === "string" ? parseJson(input, null) : input) as Record<
    string,
    unknown
  > | null;
  if (!value || typeof value.id !== "string") return null;
  if (value.disable === true) return { id: value.id, disable: true };
  if (typeof value.commit === "string" && typeof value.version === "string") {
    return { id: value.id, commit: value.commit, version: value.version };
  }
  return null;
}

/** The extension `id` as `db` has it installed, or null. */
export async function installedIn(db: CrmDb, id: string): Promise<InstalledExtension | null> {
  const row = await db.query
    .selectFrom("core_extensions")
    .select(["commit_oid", "version", "status"])
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? { commit: row.commit_oid, version: row.version, status: row.status } : null;
}

/**
 * The call that applies an `extension` change over what is installed: `extension.apply` with the
 * installed commit as its base, or `extension.disable`. Null when there is nothing to do (a
 * disable of an extension that is not installed).
 */
export function extensionCall(
  input: ExtensionChangeInput,
  installed: InstalledExtension | null,
): [string, unknown] | null {
  if ("disable" in input) {
    if (!installed || installed.status === "disabled") return null;
    return [
      "extension.disable",
      { id: input.id, reason: "Gone back to a version before it, in Build" },
    ];
  }
  return [
    "extension.apply",
    {
      id: input.id,
      commit: input.commit,
      version: input.version,
      baseCommit: installed?.commit ?? null,
    },
  ];
}

/** What undoes an `extension` change once live: the commit before it, or disabling a new one. */
export function extensionReverse(
  input: ExtensionChangeInput,
  before: InstalledExtension | null,
): BuildUndo | null {
  if ("disable" in input) {
    // Going back over a disable: install what was there (a new draft of it, if ever asked).
    return before
      ? {
          operation: "extension.apply",
          input: { id: input.id, commit: before.commit, version: before.version },
        }
      : null;
  }
  if (!before) return { operation: "extension.disable", input: { id: input.id, disable: true } };
  if (before.commit === input.commit) return null;
  return {
    operation: "extension.apply",
    input: { id: input.id, commit: before.commit, version: before.version },
  };
}

/** Whether a reverse is an extension's (it is replayed as an `extension` change). */
export function isExtensionUndo(undo: BuildUndo): boolean {
  return undo.operation === "extension.apply" || undo.operation === "extension.disable";
}

/** The reverse's change input. */
export function undoInput(undo: BuildUndo): ExtensionChangeInput | null {
  const input = undo.input as Record<string, unknown>;
  return undo.operation === "extension.disable"
    ? typeof input.id === "string"
      ? { id: input.id, disable: true }
      : null
    : extensionChangeInput(input);
}

/** The names a later change may mention: the extension's id and its objects. */
export function extensionNames(manifest: ExtensionManifest): string[] {
  return [manifest.id, ...Object.keys(manifest.objects ?? {}).map((o) => `${manifest.id}.${o}`)];
}

type Labelled = { label?: string; plural?: string };

function objectLabel(manifest: ExtensionManifest, object: string): string {
  const key = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : object;
  const spec = (manifest.objects as Record<string, Labelled> | undefined)?.[key];
  return spec?.label ?? key;
}

function fieldLabel(manifest: ExtensionManifest, object: string, field: string): string {
  const key = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : null;
  const objects = manifest.objects as
    | Record<string, { fields?: Record<string, Labelled> }>
    | undefined;
  const own = key ? objects?.[key]?.fields?.[field] : undefined;
  const onOther = (manifest.fields as Record<string, Record<string, Labelled>> | undefined)?.[
    object
  ]?.[field.replace(`${manifest.id}.`, "")];
  return own?.label ?? onOther?.label ?? field;
}

/**
 * What publishing the change does to live data's shape, in plain words, from its reconcile plan:
 * new kinds of record (their tables empty), fields added, fields hidden with their data kept.
 */
export function extensionLive(
  manifest: ExtensionManifest,
  changes: readonly Pick<SchemaChange, "kind" | "object" | "field">[],
): string[] {
  const lines: string[] = [];
  for (const change of changes) {
    const object = objectLabel(manifest, change.object);
    const field = change.field ? fieldLabel(manifest, change.object, change.field) : null;
    switch (change.kind) {
      case "create_object":
        lines.push(`${object}: a new kind of record, empty`);
        break;
      case "add_field":
        if (!changes.some((c) => c.kind === "create_object" && c.object === change.object)) {
          lines.push(`${field} on ${object}: a new field, empty`);
        }
        break;
      case "hide_field":
        lines.push(`${field} on ${object}: hidden, its data kept`);
        break;
      case "hide_object":
        lines.push(`${object}: hidden, its records kept`);
        break;
      case "restore_field":
        lines.push(`${field} on ${object}: shown again, with its data`);
        break;
      case "restore_object":
        lines.push(`${object}: shown again, with its records`);
        break;
      case "rename_field":
        lines.push(`${field} on ${object}: renamed, its data kept`);
        break;
      case "change_type":
        lines.push(`${field} on ${object}: its type changes, its data converted`);
        break;
      case "carry_parties":
        lines.push(`${object}: a retired object's records carried onto its parties`);
        break;
      default:
        break;
    }
  }
  return lines;
}

/** The plain-words line of an `extension` change, when the builder wrote none. */
export function extensionWords(
  manifest: ExtensionManifest,
  installedBefore: boolean,
  changes: readonly Pick<SchemaChange, "kind" | "object">[],
): string {
  const made = changes
    .filter((c) => c.kind === "create_object")
    .map((c) => objectLabel(manifest, c.object));
  if (made.length) return `New record: ${made.join(", ")}`;
  const name = manifest.label ?? manifest.id;
  return installedBefore ? `Changes to ${name}` : `New: ${name}`;
}
