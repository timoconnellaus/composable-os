// The deployment's objects as the UI sees them: `schema.objects` (core objects plus extension
// objects and fields, from the field registry), converted to the client-side ObjectDefinition the
// generic DataTable, FilterBuilder and ColumnPicker take.
import type { FieldInfo, ObjectInfo } from "@composable-os/core";
import type { FieldDefinition, FieldType, ObjectDefinition } from "@composable-os/core/client";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { opQueryOptions, useOp } from "./query.ts";

export type { FieldInfo, ObjectInfo };

/**
 * All objects (`schema.objects`), shared by route loaders and components. Kept for minutes: the
 * schema changes with what is installed, and a write that installs asks again (SHELL_WRITES,
 * lib/query.ts; ADR 1250).
 */
export const schemaObjectsQuery = () =>
  opQueryOptions("schema.objects", {}, { staleTime: 5 * 60_000 });

/** All objects. */
export function useSchemaObjects() {
  return useQuery(schemaObjectsQuery());
}

/** All objects, already in the cache (the route's loader awaited `schemaObjectsQuery`). */
export function useSuspenseSchemaObjects() {
  return useSuspenseQuery(schemaObjectsQuery());
}

export function useObjectInfo(name: string): {
  object: ObjectInfo | undefined;
  isPending: boolean;
  error: Error | null;
} {
  const query = useSchemaObjects();
  return {
    object: query.data?.objects.find((o) => o.name === name),
    isPending: query.isPending,
    error: query.error,
  };
}

/** Extension objects (`<extension>.<object>`), for the menu and for Settings' set-up lists. */
export function useExtensionObjects(): ObjectInfo[] {
  const query = useSchemaObjects();
  return (query.data?.objects ?? [])
    .filter((o) => o.extension && o.name.includes("."))
    .sort((a, b) => (a.place?.order ?? 100) - (b.place?.order ?? 100));
}

/**
 * The client-side registry entry for an object. Multi-valued fields get a placeholder `related`
 * so the filter builder offers "has a value that…" operators; the server holds the real SQL.
 */
export function toObjectDefinition(info: ObjectInfo): ObjectDefinition {
  const fields: FieldDefinition[] = info.fields.map((f) => ({
    name: f.name,
    label: f.label,
    type: f.type as FieldType,
    ...(f.enumValues ? { enumValues: f.enumValues } : {}),
    ...(f.multi ? { related: { from: "", link: "", column: "" } } : { column: f.name }),
    // Neither the host's own bookkeeping nor a name kept beside its field (whose own filter is
    // the one to use) is offered as a filter (U14).
    filterable: f.filterable && !f.internal && !f.options?.snapshotOf,
    sortable: f.sortable,
    ...(f.track ? { track: "timeline" as const } : {}),
    ...(f.extension ? { extension: f.extension } : {}),
    ...(f.fieldType ? { fieldType: f.fieldType } : {}),
    ...(f.options ? { options: f.options } : {}),
    ...(f.readOnly ? { readOnly: true } : {}),
    ...(f.required ? { required: true } : {}),
  }));
  const titleField = info.titleField ?? fields[0]?.name ?? "id";
  return {
    name: info.name,
    label: info.label,
    source: info.view,
    fields,
    defaultSort: {
      field: fields.some((f) => f.name === titleField && f.sortable) ? titleField : "id",
      direction: "asc",
    },
    ...(info.extension ? { extension: info.extension } : {}),
    ...(info.plural ? { plural: info.plural } : {}),
    titleField,
  };
}

/** Extension fields of an object grouped by the extension that added them. */
export function fieldsByExtension(info: ObjectInfo): [string, FieldInfo[]][] {
  const groups = new Map<string, FieldInfo[]>();
  for (const field of info.fields) {
    if (!field.extension) continue;
    groups.set(field.extension, [...(groups.get(field.extension) ?? []), field]);
  }
  return [...groups];
}

/** Router path of a record page. */
export function recordHref(object: string, id: string): string {
  switch (object) {
    case "person":
      return `/people/${id}`;
    case "organisation":
      return `/organisations/${id}`;
    case "task":
      return "/tasks";
    case "activity":
      return "/activity";
    case "order":
      return `/orders/${id}`;
    case "subscription":
      return `/subscriptions/${id}`;
    case "conversation":
      return `/inbox/${id}`;
    // A private chat is on the page of the person it is with (stage 159).
    case "chat":
      return `/people/${id}`;
    default:
      return `/x/${object}/${id}`;
  }
}

/**
 * An error from writing a record of `info`, in the person's terms (U19): the host names a field
 * as `<object>.<field>` (for the assistant and MCP clients), which a person reads as its label.
 */
export function recordErrorMessage(error: unknown, info: ObjectInfo): string {
  // Not the host's answer (the connection dropped): what happened and what to do, never
  // "Something went wrong".
  if (!(error instanceof Error) || !error.message.trim()) {
    return "That didn't reach the server. Check your connection, then try again.";
  }
  const prefix = `${info.name}.`;
  // Several made at once (record.createMany) share their answers: which one is of no use.
  let out = error.message.replace(/^Record \d+: /, "");
  for (const field of [...info.fields].sort((a, b) => b.name.length - a.name.length)) {
    out = out.replaceAll(`${prefix}${field.name}`, field.label);
  }
  // "Invalid value for Classes before: untilMinute: At least 1" reads "Classes before: At least 1".
  out = out.replace(/^Invalid value for ([^:]+): [A-Za-z0-9_.]+: /, "$1: ");
  // "Ticket type is required": say what to do about it.
  return / is required\.?$/.test(out)
    ? `${out.replace(/\.$/, "")}. Fill it in, then save again.`
    : out;
}

/**
 * Extensions' names as people read them ("Daily checks"), from the installed list; an id the
 * list lacks reads as itself capitalised. Never the bare id (U14).
 */
export function useExtensionLabel(): (id: string | null | undefined) => string {
  const list = useOp("extension.list", {}, { staleTime: 5 * 60_000 });
  return (id) => {
    if (!id) return "";
    const found = list.data?.items.find((e) => e.id === id)?.label;
    return found ?? `${id.charAt(0).toUpperCase()}${id.slice(1)}`;
  };
}
