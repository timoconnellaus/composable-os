// Generic record page for an extension object: RecordLayout with Overview (its fields, from the
// field registry, edited with the field widgets), Timeline and History tabs, and Trash.
import { Button } from "@composable-os/ui/components/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BoxIcon, Trash2Icon } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import { SimilarRecordsCard } from "#/components/ai/similar-records";
import { RecordSummaryCard } from "#/components/ai/summary";
import { AskAiButton } from "#/components/assistant/ask-buttons";
import {
  ManualAutomationButtons,
  RecordAutomationsCard,
} from "#/components/automations/record-automations";
import { EmptyState } from "#/components/empty-state";
import { FieldsCard } from "#/components/fields/fields-card";
import { useRecordHistory, useTimeline } from "#/components/record/adapters";
import { AnswersCard } from "#/components/record/answers-card";
import { CapacityCard } from "#/components/record/capacity-card";
import { HistoryList } from "#/components/record/history";
import { PublishCard } from "#/components/record/publish-card";
import { RecordActionButtons } from "#/components/record/record-actions";
import { RecordLayout, RecordLayoutSkeleton } from "#/components/record/record-layout";
import { useRecordName } from "#/components/record/record-name";
import {
  type CoreSections,
  isRecordTabValue,
  useRecordTabs,
} from "#/components/record/record-tabs";
import { Timeline } from "#/components/record/timeline";
import { formatDateTime } from "#/lib/format";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import {
  fieldsByExtension,
  type ObjectInfo,
  recordErrorMessage,
  toObjectDefinition,
  useExtensionLabel,
  useObjectInfo,
} from "#/lib/schema";

export const Route = createFileRoute("/_app/x/$object/$id")({
  // A tab key (`bookings`), or a value from before named tabs, which opens the tab holding it.
  validateSearch: (search: Record<string, unknown>): { tab?: string } =>
    isRecordTabValue(search.tab) ? { tab: search.tab } : {},
  component: ExtensionRecordPage,
});

function ExtensionRecordPage() {
  const { object: name, id } = Route.useParams();
  const { object, isPending } = useObjectInfo(name);
  if (isPending) return <RecordLayoutSkeleton />;
  if (!object) {
    return (
      <EmptyState
        icon={BoxIcon}
        title="This page isn’t here"
        description="What it showed may have been removed from your app."
        action={
          <Button asChild variant="outline">
            <Link to="/">Go home</Link>
          </Button>
        }
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return <RecordPage key={`${name}:${id}`} info={object} id={id} />;
}

function RecordPage({ info, id }: { info: ObjectInfo; id: string }) {
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/$id" });
  const record = useOp("record.get", { object: info.name, id });
  const timeline = useTimeline(info.name, id);
  const history = useRecordHistory(info.name, id);
  const definition = useMemo(() => toObjectDefinition(info), [info]);
  const remove = useOpMutation("record.delete", { invalidates: ["record."] });
  const name = useRecordName(info, record.data ?? { values: {} });
  const extensionLabel = useExtensionLabel();
  const data = record.data;
  const groups = fieldsByExtension(info);
  // A form's answers are read question by question in their own card, not as a field (stage 29).
  const own = (groups.find(([ext]) => ext === info.extension)?.[1] ?? []).filter(
    (f) => f.name !== info.answersField,
  );
  const others = groups.filter(
    ([ext, fields]) => ext !== info.extension && fields.some((f) => !f.internal),
  );
  // Core's own sections, by the id the host places in a tab (CORE_RECORD_SECTIONS).
  const core: CoreSections = {
    fields: data
      ? {
          content: (
            <>
              {info.answersField && <AnswersCard object={info.name} id={id} />}
              <FieldsCard
                title="Details"
                object={info.name}
                id={id}
                fields={own}
                values={data.values}
                testId="record-fields"
              />
              {others.map(([extension, fields]) => (
                <FieldsCard
                  key={extension}
                  title={extensionLabel(extension)}
                  object={info.name}
                  id={id}
                  fields={fields}
                  values={data.values}
                  testId={`extension-fields-${extension}`}
                />
              ))}
            </>
          ),
          titled: true,
        }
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
  const page = useRecordTabs(info.name, id, core);

  if (record.isPending) return <RecordLayoutSkeleton />;
  if (record.error || !record.data) {
    // U19: what happened and what to do, never the host's words about ids.
    const notFound =
      !record.error ||
      (record.error instanceof OperationCallError && record.error.code === "not_found");
    return (
      <EmptyState
        icon={BoxIcon}
        title={
          notFound ? `${info.label} not found` : `Could not open this ${info.label.toLowerCase()}`
        }
        description={
          notFound
            ? "It may have been deleted. Look in Trash to restore it, or go back to the list."
            : errorMessage(record.error)
        }
        action={
          <Button asChild variant="outline">
            <Link to="/x/$object" params={{ object: info.name }}>
              Back to {(info.plural ?? info.label).toLowerCase()}
            </Link>
          </Button>
        }
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  const values = record.data.values;
  const createdAt = record.data.createdAt;
  const updatedAt = record.data.updatedAt;

  async function onDelete() {
    try {
      await remove.mutateAsync({ object: info.name, id });
      toast.success(`${info.label} moved to Trash`);
      navigate({ to: "/x/$object", params: { object: info.name } });
    } catch (error) {
      toast.error(recordErrorMessage(error, info));
    }
  }

  return (
    <RecordLayout
      back={{ to: "/x/$object", params: { object: info.name }, label: info.plural ?? info.label }}
      squareAvatar
      record={{ object: info.name, id }}
      title={name}
      subtitle={
        <Link to="/x/$object" params={{ object: info.name }} className="hover:underline">
          {info.label}
        </Link>
      }
      actions={
        <>
          <RecordActionButtons object={info.name} id={id} values={values} />
          <ManualAutomationButtons object={info.name} id={id} />
          <AskAiButton record={{ object: info.name, id, label: name }} />
          <Button variant="outline" onClick={onDelete} disabled={remove.isPending}>
            <Trash2Icon />
            Delete
          </Button>
        </>
      }
      tab={page.resolve(tab)}
      onTabChange={(next) =>
        navigate({ search: next === page.tabs[0]?.value ? {} : { tab: next }, replace: true })
      }
      tabs={page.tabs}
      tabsPending={page.isPending}
      side={
        <>
          {info.name === "deals.deal" && <RecordSummaryCard object="deals.deal" id={id} />}
          {info.capacity && <CapacityCard object={info.name} id={id} />}
          {info.publishable && (
            <PublishCard
              object={info.name}
              id={id}
              values={values}
              slugField={info.publishable.slug}
              slugPath={
                info.fields.find((f) => f.name === info.publishable?.slug)?.options?.path as
                  | string
                  | undefined
              }
              hasPreview={info.publishable.public}
              acknowledged={info.publishable.acknowledged}
            />
          )}
          {page.panels}
          <RecordAutomationsCard object={info.name} id={id} />
          <dl className="grid gap-1 rounded-lg border p-4 text-sm">
            <dt className="text-muted-foreground">Created</dt>
            <dd>{formatDateTime(createdAt)}</dd>
            <dt className="text-muted-foreground">Updated</dt>
            <dd>{formatDateTime(updatedAt)}</dd>
            <dt className="text-muted-foreground">Extension</dt>
            <dd>{extensionLabel(info.extension)}</dd>
          </dl>
          {info.name === "deals.deal" && <SimilarRecordsCard object="deals.deal" id={id} />}
        </>
      }
    />
  );
}
