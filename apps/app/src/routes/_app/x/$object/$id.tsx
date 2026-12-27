// Generic record page for an extension object: RecordLayout with Overview (its fields, from the
// field registry, edited with the field widgets), Timeline and History tabs, and Trash.
import { Button } from "@composable-os/ui/components/button";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { BoxIcon, Trash2Icon } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import { SimilarRecordsCard } from "#/components/ai/similar-records";
import { RecordSummaryCard } from "#/components/ai/summary";
import { AskAiButton } from "#/components/assistant/ask-buttons";
import {
  ManualAutomationButtons,
  useRecordRuns,
} from "#/components/automations/record-automations";
import { EmptyState } from "#/components/empty-state";
import { FieldBadge } from "#/components/fields/field-badge";
import { FieldsCard } from "#/components/fields/fields-card";
import { DifferentAtCard } from "#/components/locations/values-at";
import { useRecordHistory, useTimeline } from "#/components/record/adapters";
import { CapacityCard } from "#/components/record/capacity-card";
import { HistoryList } from "#/components/record/history";
import { PublishCard } from "#/components/record/publish-card";
import { RecordActionButtons } from "#/components/record/record-actions";
import { RecordLayout, RecordLayoutSkeleton } from "#/components/record/record-layout";
import { useRecordName } from "#/components/record/record-name";
import { recordReads } from "#/components/record/record-reads";
import {
  type CoreSections,
  isRecordTabValue,
  useRecordTabs,
} from "#/components/record/record-tabs";
import { Timeline } from "#/components/record/timeline";
import { useCoveredFields, useRecordPageScreen } from "#/components/screens/screens";
import { formatDateTime } from "#/lib/format";
import { OperationCallError } from "#/lib/operations";
import { opensWith, read, readDrawn, usePageComing } from "#/lib/page-reads";
import { errorMessage, readCached, useOp, useOpMutation } from "#/lib/query";
import {
  fieldsByExtension,
  type ObjectInfo,
  recordErrorMessage,
  schemaObjectsQuery,
  toObjectDefinition,
  useExtensionLabel,
  useSuspenseSchemaObjects,
} from "#/lib/schema";

export const Route = createFileRoute("/_app/x/$object/$id")({
  staticData: { pageWidth: "standard", skeleton: "record" },
  // A tab key (`bookings`), or a value from before named tabs, which opens the tab holding it.
  validateSearch: (search: Record<string, unknown>): { tab?: string } =>
    isRecordTabValue(search.tab) ? { tab: search.tab } : {},
  // Rendered in the browser only: its data is read there, never in the server render (ADR 1250).
  ssr: false,
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  // The objects first: the page is drawn from them.
  loader: async (page) => {
    const { object, id } = page.params;
    const { objects } = await readCached(page.context.queryClient, schemaObjectsQuery());
    const info = objects.find((o) => o.name === object);
    const record = read("record.get", { object, id });
    return opensWith(page, [
      record,
      async (client) => {
        const { values } = await record(client);
        if (!info) return;
        await readDrawn(() => (
          <>
            <RecordDetails info={info} id={id} values={values} />
            <DifferentAtCard info={info} id={id} values={values} covered={NONE} />
          </>
        ))(client);
      },
      recordReads(page.context, object, id, page.deps.tab),
      info?.capacity && readDrawn(() => <CapacityCard object={object} id={id} />),
      info?.publishable && read("record.versions", { object, id }),
      info?.name === "deals.deal" &&
        page.context.ai &&
        read(
          "summary.get",
          { subject: { kind: "record", object: info.name, id } },
          { staleTime: 30_000 },
        ),
    ]);
  },
  pendingComponent: RecordLayoutSkeleton,
  component: ExtensionRecordPage,
});

function ExtensionRecordPage() {
  const coming = usePageComing();
  const { object: name, id } = Route.useParams();
  const object = useSuspenseSchemaObjects().data.objects.find((o) => o.name === name);
  if (coming) return <RecordLayoutSkeleton />;
  if (!object) {
    return (
      <EmptyState
        icon={BoxIcon}
        title="This page isn’t here"
        description="What it showed may belong to an extension that was removed. Choose another page from the menu."
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return <ObjectRecordPage key={`${name}:${id}`} info={object} id={id} />;
}

/**
 * A record whose object has a screen for its page (ADR 1260) opens in that screen, for whoever
 * may open it: a program opens in the builder. Anyone else gets the generic page.
 */
function ObjectRecordPage({ info, id }: { info: ObjectInfo; id: string }) {
  const page = useRecordPageScreen(info.name);
  if (page.isPending) return <RecordLayoutSkeleton />;
  if (page.screen) return <Navigate to={page.screen.route} search={{ record: id }} replace />;
  return <RecordPage info={info} id={id} />;
}

/** The record's fields: its own as Details, then a card for each extension that adds some. */
function RecordDetails({
  info,
  id,
  values,
}: {
  info: ObjectInfo;
  id: string;
  values: Record<string, unknown>;
}) {
  const extensionLabel = useExtensionLabel();
  const groups = fieldsByExtension(info);
  // A field a screen of its pack shows on this page is that screen's, not Details' too (ADR 2132).
  const covered = useCoveredFields(info.name);
  const own = (groups.find(([ext]) => ext === info.extension)?.[1] ?? []).filter(
    (f) => !covered.has(f.name),
  );
  const others = groups.filter(
    ([ext, fields]) => ext !== info.extension && fields.some((f) => !f.internal),
  );
  return (
    <>
      <FieldsCard
        title="Details"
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

const NONE: ReadonlySet<string> = new Set();

function RecordPage({ info, id }: { info: ObjectInfo; id: string }) {
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/$id" });
  const record = useOp("record.get", { object: info.name, id });
  const timeline = useTimeline(info.name, id);
  const history = useRecordHistory(info.name, id);
  const runs = useRecordRuns(info.name, id);
  const definition = useMemo(() => toObjectDefinition(info), [info]);
  const remove = useOpMutation("record.delete", { invalidates: ["record."] });
  const name = useRecordName(info, record.data ?? { values: {} });
  const extensionLabel = useExtensionLabel();
  const data = record.data;
  const covered = useCoveredFields(info.name);
  // Core's own sections, by the id the host places in a tab (CORE_RECORD_SECTIONS).
  const core: CoreSections = {
    fields: data
      ? {
          content: <RecordDetails info={info} id={id} values={data.values} />,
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
          runs={runs}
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
  const badgeField = info.fields.find((f) => f.name === page.badgeField);
  const badgeValue = badgeField ? values[badgeField.name] : null;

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
      back={
        page.list
          ? { href: page.list.route, label: page.list.label }
          : { to: "/x/$object", params: { object: info.name }, label: info.plural ?? info.label }
      }
      badge={badgeField && badgeValue ? <FieldBadge field={badgeField} value={badgeValue} /> : null}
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
          {page.header}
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
          <DifferentAtCard info={info} id={id} values={values} covered={covered} />
          {info.publishable && (
            <PublishCard
              object={info.name}
              id={id}
              values={values}
              slugField={info.publishable.slug}
              hasPreview={info.publishable.public}
              acknowledged={info.publishable.acknowledged}
            />
          )}
          {page.panels}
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
