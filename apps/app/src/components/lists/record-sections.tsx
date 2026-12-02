// Core's own sections of an extension object's record (its fields, timeline and history), by the
// id the host places them under in a tab (CORE_RECORD_SECTIONS). The record page draws them in
// its tabs, and a library's expanded sheet the same (stage 86 Part F: "it shows the item's
// sections, as its page would").
import type { ObjectDefinition } from "@composable-os/core/client";
import { useMemo } from "react";
import { useMessages } from "#/lib/messages";
import { type ObjectInfo, toObjectDefinition, useExtensionLabel } from "#/lib/schema";
import { FieldsCard } from "../fields/fields-card.tsx";
import { useRecordHistory, useTimeline } from "../record/adapters.ts";
import { HistoryList } from "../record/history.tsx";
import type { CoreSections } from "../record/record-tabs.tsx";
import { Timeline } from "../record/timeline.tsx";

/** The record's own fields and other packs' fields on it, each as a card. */
export function RecordFieldCards({
  info,
  id,
  values,
}: {
  info: ObjectInfo;
  id: string;
  values: Record<string, unknown>;
}) {
  const t = useMessages("app");
  const extensionLabel = useExtensionLabel();
  const groups = new Map<string, ObjectInfo["fields"]>();
  for (const field of info.fields) {
    if (!field.extension) continue;
    groups.set(field.extension, [...(groups.get(field.extension) ?? []), field]);
  }
  const own = groups.get(info.extension ?? "") ?? [];
  const others = [...groups].filter(
    ([ext, fields]) => ext !== info.extension && fields.some((f) => !f.internal),
  );
  return (
    <>
      <FieldsCard
        title={t("list.record.details")}
        object={info.name}
        id={id}
        fields={own}
        values={values}
        testId="record-fields"
      />
      {others.map(([extension, fields]) => (
        <FieldsCard
          key={extension}
          title={extensionLabel(extension)}
          object={info.name}
          id={id}
          fields={fields}
          values={values}
          testId={`extension-fields-${extension}`}
        />
      ))}
    </>
  );
}

/**
 * Core's sections of one record. `values` null (still reading): no fields section yet.
 */
export function useCoreSections(
  info: ObjectInfo,
  id: string,
  values: Record<string, unknown> | null,
): CoreSections {
  const timeline = useTimeline(info.name, id);
  const history = useRecordHistory(info.name, id);
  const definition: ObjectDefinition = useMemo(() => toObjectDefinition(info), [info]);
  return {
    fields: values
      ? { content: <RecordFieldCards info={info} id={id} values={values} />, titled: true }
      : null,
    timeline: {
      content: (
        <Timeline
          items={timeline.data}
          isPending={timeline.isPending}
          error={timeline.error}
          hasMore={timeline.hasMore}
          onLoadMore={timeline.loadMore}
          isLoadingMore={timeline.isLoadingMore}
          loadMoreFailed={timeline.loadMoreFailed}
        />
      ),
    },
    history: {
      content: (
        <HistoryList
          object={definition}
          info={info}
          entries={history.data}
          isPending={history.isPending}
          error={history.error}
          hasMore={history.hasMore}
          onLoadMore={history.loadMore}
          isLoadingMore={history.isLoadingMore}
          loadMoreFailed={history.loadMoreFailed}
        />
      ),
    },
  };
}
