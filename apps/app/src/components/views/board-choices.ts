// A board's columns (ADR 0056, ADR 0103): a single-select's choices, or the records a relation
// points at. When the relation is the object's stage (its stage behaviour), columns are the
// stages in order, limited to the pipeline the board's filter names, so a Deals board shows
// Lead → Qualified → … → Won, Lost. A related record is named as record pages name it, never by
// its id; two columns of the same name each say when the record was added (COS-63).
import type { Filter } from "@composable-os/core/client";
import { useQuery } from "@tanstack/react-query";
import { useBusinessPlace } from "#/lib/business-place";
import { callOp } from "#/lib/operations";
import { useRecordNames, type When, withRepeatDetails } from "#/lib/record-names";
import { type FieldInfo, type ObjectInfo, useObjectInfo } from "#/lib/schema";

export interface BoardChoice {
  value: string;
  label: string;
  /** "Added 3 Dec, 9:14 am", only when another choice has the same label. */
  detail?: string | null;
}

/** A related record as the board reads it. */
interface RelatedRecord {
  id: string;
  values: Record<string, unknown>;
  createdAt?: string | null;
}

/** The groups a stage board's columns are ordered and prefixed by (pipelines). */
export interface ChoiceGroups {
  /** The stage's relation to its group. */
  key: string;
  /** Each group's id, in the group object's order, and its title. */
  groups: readonly { id: string; title: string | null }[];
}

/**
 * The columns for related records: each one's name (`names`, in order), prefixed by its group's
 * title on a board of several groups ("Kitchen reno: Stage"), with "Added …" on repeated labels.
 */
export function relatedChoices(
  items: readonly RelatedRecord[],
  names: readonly string[],
  grouped: ChoiceGroups | null,
  when: When = {},
): BoardChoice[] {
  let rows = items.map((r, i) => ({ r, name: names[i] ?? "", i }));
  let prefix = (_r: RelatedRecord) => "";
  if (grouped) {
    const order = new Map(grouped.groups.map((g, i) => [g.id, i] as const));
    const titles = new Map(grouped.groups.map((g) => [g.id, g.title] as const));
    const groupOf = (r: RelatedRecord) => String(r.values[grouped.key] ?? "");
    rows = rows.sort(
      (a, b) => (order.get(groupOf(a.r)) ?? 999) - (order.get(groupOf(b.r)) ?? 999) || a.i - b.i,
    );
    prefix = (r) => {
      const title = titles.get(groupOf(r));
      return titles.size > 1 && title ? `${title}: ` : "";
    };
  }
  return withRepeatDetails(
    rows.map(({ r, name }) => ({
      value: r.id,
      name: `${prefix(r)}${name}`,
      createdAt: r.createdAt ?? null,
    })),
    when,
  ).map((c) => ({ value: c.value, label: c.name, detail: c.detail }));
}

interface Stages {
  field: string;
  group?: string;
  stage: { order: string; group?: string };
}

/** The value of an `eq` condition on `field` at the top of a filter (or of its `and`). */
export function eqValue(filter: Filter | null | undefined, field: string): string | null {
  if (!filter) return null;
  if ("field" in filter) {
    return filter.field === field && filter.op === "eq" && typeof filter.value === "string"
      ? filter.value
      : null;
  }
  if ("and" in filter) {
    for (const part of filter.and) {
      const found = eqValue(part, field);
      if (found) return found;
    }
  }
  return null;
}

function relationTarget(info: ObjectInfo, field: string): string {
  const to = info.fields.find((f) => f.name === field)?.options?.to;
  return typeof to === "string" ? to : "";
}

function selectChoices(field: FieldInfo): BoardChoice[] {
  const choices = field.options?.choices as { value: string; label?: string }[] | undefined;
  if (choices) return choices.map((c) => ({ value: c.value, label: c.label ?? c.value }));
  return (field.enumValues ?? []).map((v) => ({
    value: v,
    label: v.charAt(0).toUpperCase() + v.slice(1),
  }));
}

export function useBoardChoices(
  info: ObjectInfo,
  field: FieldInfo | undefined,
  filter: Filter | null | undefined,
): BoardChoice[] {
  const to = field?.fieldType === "relation" ? String(field.options?.to ?? "") : "";
  const stages = info.stages as Stages | null;
  const isStage = Boolean(field && stages && stages.field === field.name);
  const group = isStage && stages?.group ? eqValue(filter, stages.group) : null;
  const related = useQuery({
    queryKey: ["op", "record.list", to, "board-choices", isStage, group],
    enabled: Boolean(to),
    staleTime: 60_000,
    queryFn: () =>
      callOp("record.list", {
        object: to,
        limit: 200,
        ...(isStage && stages
          ? {
              sort: { field: stages.stage.order, direction: "asc" as const },
              ...(group && stages.stage.group
                ? { filter: { field: stages.stage.group, op: "eq" as const, value: group } }
                : {}),
            }
          : {}),
      }),
  });
  // Without a group in the filter, stages of every group show, grouped in the group object's
  // default order (pipelines by name) and then by stage order.
  const groupObject = isStage && !group && stages?.group ? relationTarget(info, stages.group) : "";
  const groups = useQuery({
    queryKey: ["op", "record.list", groupObject, "board-groups"],
    enabled: Boolean(groupObject),
    staleTime: 60_000,
    queryFn: () => callOp("record.list", { object: groupObject, limit: 200 }),
  });
  const { object: target } = useObjectInfo(to);
  const items = related.data?.items ?? [];
  const names = useRecordNames(target, items);
  const { zone } = useBusinessPlace();
  if (!field) return [];
  if (!to) return selectChoices(field);
  const grouped =
    groupObject && stages?.stage.group
      ? {
          key: stages.stage.group,
          groups: (groups.data?.items ?? []).map((g) => ({ id: g.id, title: g.title })),
        }
      : null;
  return relatedChoices(items, names, grouped, { zone });
}
