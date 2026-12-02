// Generic record page for an extension object: RecordLayout with Overview (its fields, from the
// field registry, edited with the field widgets), Timeline and History tabs, and Trash. A log
// made by hand on this kind of record is made here (stage 86 Part A, `byHand.on`: "Add a guest"
// on an event). Words from the app's message file (U32).
import { Button } from "@composable-os/ui/components/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BoxIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { SimilarRecordsCard } from "#/components/ai/similar-records";
import { RecordSummaryCard } from "#/components/ai/summary";
import { AskAiButton } from "#/components/assistant/ask-buttons";
import {
  ManualAutomationButtons,
  RecordAutomationsCard,
} from "#/components/automations/record-automations";
import { EmptyState } from "#/components/empty-state";
import { MadeHereButtons } from "#/components/lists/made-here";
import { useCoreSections } from "#/components/lists/record-sections";
import { CapacityCard } from "#/components/record/capacity-card";
import { PublishCard } from "#/components/record/publish-card";
import { RecordActionButtons } from "#/components/record/record-actions";
import { RecordLayout, RecordLayoutSkeleton } from "#/components/record/record-layout";
import { useRecordName } from "#/components/record/record-name";
import { isRecordTabValue, useRecordTabs } from "#/components/record/record-tabs";
import { focusParam, useFocusRecord } from "#/lib/focus-record";
import { formatDateTime } from "#/lib/format";
import { useMessages } from "#/lib/messages";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import {
  type ObjectInfo,
  recordErrorMessage,
  useExtensionLabel,
  useObjectInfo,
} from "#/lib/schema";

export const Route = createFileRoute("/_app/x/$object/$id")({
  // A tab key (`bookings`), or a value from before named tabs, which opens the tab holding it;
  // and the record a search hit opened it at (`focus`, a ticket on its event: scrolled to).
  validateSearch: (search: Record<string, unknown>): { tab?: string; focus?: string } => {
    const focus = focusParam(search.focus);
    return {
      ...(isRecordTabValue(search.tab) ? { tab: search.tab } : {}),
      ...(focus ? { focus } : {}),
    };
  },
  component: ExtensionRecordPage,
});

function ExtensionRecordPage() {
  const t = useMessages("app");
  const { object: name, id } = Route.useParams();
  const { object, isPending } = useObjectInfo(name);
  if (isPending) return <RecordLayoutSkeleton />;
  if (!object) {
    return (
      <EmptyState
        icon={BoxIcon}
        title={t("list.notFound")}
        description={t("list.notFoundHelp")}
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return <RecordPage key={`${name}:${id}`} info={object} id={id} />;
}

function RecordPage({ info, id }: { info: ObjectInfo; id: string }) {
  const t = useMessages("app");
  const { tab, focus } = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/$id" });
  const record = useOp("record.get", { object: info.name, id });
  useFocusRecord(focus, Boolean(record.data));
  const remove = useOpMutation("record.delete", { invalidates: ["record."] });
  const name = useRecordName(info, record.data ?? { values: {} });
  const extensionLabel = useExtensionLabel();
  // Core's own sections, by the id the host places in a tab (CORE_RECORD_SECTIONS).
  const core = useCoreSections(info, id, record.data?.values ?? null);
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
          notFound
            ? t("list.record.notFound", { object: info.label })
            : t("list.record.cannotOpen", { object: info.label.toLowerCase() })
        }
        description={notFound ? t("list.record.notFoundHelp") : errorMessage(record.error)}
        action={
          <Button asChild variant="outline">
            <Link to="/x/$object" params={{ object: info.name }}>
              {t("list.record.back", { things: (info.plural ?? info.label).toLowerCase() })}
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
      toast.success(t("list.record.trashed", { object: info.label }));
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
          <MadeHereButtons object={info.name} id={id} />
          <RecordActionButtons object={info.name} id={id} values={values} />
          <ManualAutomationButtons object={info.name} id={id} />
          <AskAiButton record={{ object: info.name, id, label: name }} />
          <Button variant="outline" onClick={onDelete} disabled={remove.isPending}>
            <Trash2Icon />
            {t("list.record.delete")}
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
              hasPreview={info.publishable.public}
              acknowledged={info.publishable.acknowledged}
            />
          )}
          {page.panels}
          <RecordAutomationsCard object={info.name} id={id} />
          <dl className="grid gap-1 rounded-lg border p-4 text-sm">
            <dt className="text-muted-foreground">{t("list.record.created")}</dt>
            <dd>{formatDateTime(createdAt)}</dd>
            <dt className="text-muted-foreground">{t("list.record.updated")}</dt>
            <dd>{formatDateTime(updatedAt)}</dd>
            <dt className="text-muted-foreground">{t("list.record.extension")}</dt>
            <dd>{extensionLabel(info.extension)}</dd>
          </dl>
          {info.name === "deals.deal" && <SimilarRecordsCard object="deals.deal" id={id} />}
        </>
      }
    />
  );
}
