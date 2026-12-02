// An extension object's list (`/x/<extension>.<object>`), drawn by its role (stage 86 Part G, ADR
// 1080, U28): a `work` object's queue, a `library` object's library (and a `sold` object's
// catalogue once its editor is built), and otherwise the generic list: the same fixed header,
// live count, virtualised DataTable, FilterBuilder, ColumnPicker and saved views as core lists,
// driven by the field registry (schema.objects) and fed by record.list. A set-up object's list is
// the generic one; a log's is too, read-only and with no New button, saying where its records are
// made and shown (U31): it has no tab, so only a link reaches it. A board, calendar or gallery
// the URL names, or `?table=1` (the queue's and the library's table button), opens the generic
// list for any object. Words from the app's message file (U32).
import type { ObjectDefinition } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BoxIcon, DownloadIcon, EllipsisIcon, InfoIcon, PlusIcon, UploadIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { useManualAutomations } from "#/components/automations/hooks";
import { AutomationBulkActions } from "#/components/automations/record-automations";
import { ColumnPicker } from "#/components/data-table/column-picker";
import { DataTable, type ListPage, type ListPageRequest } from "#/components/data-table/data-table";
import { EmptyState } from "#/components/empty-state";
import { CreateRecordDialog } from "#/components/fields/create-record-dialog";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { FilterBuilder } from "#/components/filter-builder/filter-builder";
import { RecordImportDialog } from "#/components/import/record-import-dialog";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { AssignByRules } from "#/components/list/assign-by-rules";
import { exportListCsv } from "#/components/list/export-csv";
import { LibraryList } from "#/components/lists/library-list";
import { hasNewButton, listPart, queueModel } from "#/components/lists/list-model";
import { QueueList } from "#/components/lists/queue-list";
import { RecordName } from "#/components/record/record-name";
import { ObjectViewBody, scrollFor, ViewTypeSwitcher } from "#/components/views/object-views";
import { SavedViewsMenu } from "#/components/views/saved-views-menu";
import {
  parseViewSearchLoose,
  useViewState,
  type ViewDefaults,
  type ViewSearch,
} from "#/components/views/view-state";
import { useRecordCount } from "#/lib/count";
import { useMessages } from "#/lib/messages";
import { openParamOf } from "#/lib/open-param";
import { callOp } from "#/lib/operations";
import { errorMessage } from "#/lib/query";
import { type ObjectInfo, toObjectDefinition, useObjectInfo, useSchemaObjects } from "#/lib/schema";

/** The list's search: a view's, `table` (the generic table asked for) and `open` (a sheet). */
type ListSearch = ViewSearch & { table?: true; open?: string };

export const Route = createFileRoute("/_app/x/$object/")({
  validateSearch: (search: Record<string, unknown>): ListSearch => {
    const open = openParamOf(search);
    return {
      ...parseViewSearchLoose(search),
      ...(search.table === 1 || search.table === "1" || search.table === true
        ? { table: true as const }
        : {}),
      ...(open ? { open } : {}),
    };
  },
  component: ExtensionListPage,
});

type Row = Record<string, unknown> & { id: string };

function ExtensionListPage() {
  const t = useMessages("app");
  const { object: name } = Route.useParams();
  const { object, isPending } = useObjectInfo(name);
  if (isPending) {
    return (
      <PageLayout title={<Skeleton className="h-7 w-40" />}>
        <Skeleton className="h-64 w-full" />
      </PageLayout>
    );
  }
  if (!object) {
    return (
      <PageLayout title={t("list.notFound")}>
        <EmptyState
          icon={BoxIcon}
          title={t("list.notFound")}
          description={t("list.notFoundHelp")}
        />
      </PageLayout>
    );
  }
  return <ObjectListByRole key={object.name} info={object} />;
}

/** The part the object's role draws (Part G), with its New form. */
function ObjectListByRole({ info }: { info: ObjectInfo }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/" });
  const [creating, setCreating] = useState(false);
  const part = listPart(info, search);
  const model = part === "queue" ? queueModel(info) : null;
  const newButton = hasNewButton(info)
    ? { label: info.byHand?.label ?? "", onClick: () => setCreating(true) }
    : undefined;
  const tableHref = `/x/${info.name}?table=1`;
  const form = newButton && (
    <CreateRecordDialog
      object={info}
      open={creating}
      onOpenChange={setCreating}
      onCreated={(id) => {
        setCreating(false);
        navigate({ to: "/x/$object/$id", params: { object: info.name, id } });
      }}
    />
  );
  if (model) {
    return (
      <>
        <QueueList
          info={info}
          model={model}
          extra={search.filter}
          newButton={newButton}
          tableHref={tableHref}
        />
        {form}
      </>
    );
  }
  if (part === "library") {
    return (
      <>
        <LibraryList
          info={info}
          extra={search.filter}
          newButton={newButton}
          tableHref={tableHref}
        />
        {form}
      </>
    );
  }
  return <ObjectList info={info} readOnly={part === "log"} byWeek={part === "calendar"} />;
}

/** Where a log's records are made and shown, said over its read-only list (U31). */
function LogNote({ info }: { info: ObjectInfo }) {
  const t = useMessages("app");
  const schema = useSchemaObjects();
  const thing = info.label.toLowerCase();
  const on = info.byHand?.on ? info.fields.find((f) => f.name === info.byHand?.on) : undefined;
  const parent = on
    ? schema.data?.objects.find((o) => o.name === String(on.options?.to ?? ""))
    : undefined;
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground" data-testid="log-note">
      <InfoIcon className="mt-0.5 size-4 shrink-0" />
      {parent && info.byHand
        ? t("list.logMadeOn", {
            thing,
            parent: parent.label.toLowerCase(),
            action: info.byHand.label,
          })
        : t("list.logShown", { thing })}
    </p>
  );
}

function ObjectList({
  info,
  readOnly = false,
  byWeek = false,
}: {
  info: ObjectInfo;
  readOnly?: boolean;
  /** Opens on the week calendar, on today: a `scheduled` object's list (ADR 1080, amended). */
  byWeek?: boolean;
}) {
  const t = useMessages("app");
  const definition: ObjectDefinition = useMemo(() => toObjectDefinition(info), [info]);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/" });
  const setSearch = useCallback(
    (update: (current: ViewSearch) => ViewSearch) => navigate({ search: update, replace: true }),
    [navigate],
  );
  const available = useMemo(
    () => [
      // The host's own bookkeeping (internal fields) is never a column (U14).
      ...info.fields
        .filter((f) => f.extension && !f.internal && !f.options?.snapshotOf)
        .map((f) => f.name),
      "createdAt",
      "updatedAt",
    ],
    [info],
  );
  const defaults: ViewDefaults = useMemo(() => {
    const columns = available.slice(0, 6);
    const date = byWeek ? info.layouts.calendar?.date : undefined;
    return {
      sort: definition.defaultSort,
      columns,
      ...(date
        ? {
            type: "calendar" as const,
            layout: {
              dateField: date,
              mode: "week" as const,
              cardFields: columns.filter((c) => c !== info.titleField && c !== date).slice(0, 2),
            },
          }
        : {}),
    };
  }, [definition, available, byWeek, info]);
  const view = useViewState({ object: definition, defaults, search, setSearch });
  const [creating, setCreating] = useState(false);
  const newButton = !readOnly && hasNewButton(info);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Selection (and bulk actions) only when the object has an owner to assign by rules, or a bulk
  // manual automation.
  const bulkAutomations = useManualAutomations(info.name, "bulk");
  const titleField = definition.titleField ?? "id";

  async function onExport() {
    setExporting(true);
    try {
      const { rowCount, truncated } = await exportListCsv({
        object: definition,
        filter: view.state.filter,
        sort: view.state.sort,
        columns: view.state.columns,
      });
      const words = {
        count: rowCount,
        thing: info.label.toLowerCase(),
        things: (info.plural ?? info.label).toLowerCase(),
      };
      if (truncated) toast.warning(t("list.exportedFirst", words));
      else toast.success(t("list.exported", words));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  const fetchPage = useCallback(
    async (input: ListPageRequest): Promise<ListPage<Row>> => {
      const fields = input.fields.filter((f) => !["createdAt", "updatedAt", "id"].includes(f));
      const page = await callOp("record.list", { ...input, fields, object: info.name });
      return {
        items: page.items.map((r) => ({
          ...r.values,
          id: r.id,
          title: r.title,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        nextCursor: page.nextCursor,
      };
    },
    [info.name],
  );

  const renderCell = useMemo(() => {
    const cells: Record<string, (row: Row) => React.ReactNode> = {};
    for (const field of info.fields) {
      if (!field.extension) continue;
      cells[field.name] = (row) => <FieldDisplay field={field} value={row[field.name]} />;
    }
    cells[titleField] = (row) => (
      <Link
        to="/x/$object/$id"
        params={{ object: info.name, id: row.id }}
        className="font-medium hover:underline"
      >
        <RecordName
          info={info}
          record={{ title: (row[titleField] ?? row.title) as string | null, values: row }}
        />
      </Link>
    );
    return cells;
  }, [info, titleField]);

  const plural = info.plural ?? info.label;
  const count = useRecordCount(info.name, view.state.filter);
  const type = view.state.type;
  return (
    <PageLayout
      title={plural}
      width="fluid"
      scroll={scrollFor(type)}
      count={
        <PageCount
          value={count.data?.count}
          capped={count.data?.capped}
          isPending={count.isPending}
          noun={plural.toLowerCase()}
        />
      }
      titleAddon={
        <SavedViewsMenu
          object={info.name}
          defaultLabel={t("list.all", { things: plural.toLowerCase() })}
          view={view}
        />
      }
      description={readOnly ? <LogNote info={info} /> : undefined}
      actions={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("list.actions")}
                disabled={exporting}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* A log is made where it shows, never brought in here (U31). */}
              {!readOnly && (
                <DropdownMenuItem onSelect={() => setImporting(true)}>
                  <UploadIcon />
                  {t("list.importCsv")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => void onExport()}>
                <DownloadIcon />
                {t("list.exportCsv")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Only an object that declares how one is made by hand has a New button (ADR 1050),
              and never a log, nor a form opened from another record (`byHand.on`, Part A). */}
          {newButton && (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon />
              <span className="max-sm:sr-only">{info.byHand?.label}</span>
            </Button>
          )}
        </>
      }
      toolbar={
        <>
          <FilterBuilder object={definition} value={view.state.filter} onChange={view.setFilter} />
          <div className="flex-1" />
          <ViewTypeSwitcher info={info} view={view} />
          {type === "table" && (
            <ColumnPicker
              object={definition}
              available={available}
              value={view.state.columns}
              onChange={view.setColumns}
              required={[titleField]}
            />
          )}
        </>
      }
    >
      {type !== "table" ? (
        <ObjectViewBody info={info} view={view} />
      ) : (
        <DataTable<Row>
          object={definition}
          label={plural}
          queryKey={["op", "record.list", info.name]}
          fetchPage={fetchPage}
          columns={view.state.columns}
          availableColumns={available}
          extraFields={[titleField]}
          sort={view.state.sort}
          onSortChange={view.setSort}
          filter={view.state.filter}
          total={count.data}
          {...(bulkAutomations.length || info.ownerField
            ? {
                bulkActions: ({ ids, clear }: { ids: string[]; clear: () => void }) => (
                  <>
                    {info.ownerField && (
                      <AssignByRules object={info.name} ids={ids} onDone={clear} />
                    )}
                    <AutomationBulkActions object={info.name} ids={ids} onDone={clear} />
                  </>
                ),
              }
            : {})}
          onOpen={(row) =>
            navigate({ to: "/x/$object/$id", params: { object: info.name, id: row.id } })
          }
          renderCell={renderCell}
          empty={
            <EmptyState
              icon={BoxIcon}
              title={t("list.empty", { things: plural.toLowerCase() })}
              description={newButton ? (info.byHand?.help ?? undefined) : undefined}
              action={
                newButton ? (
                  <Button onClick={() => setCreating(true)}>
                    <PlusIcon />
                    {info.byHand?.label}
                  </Button>
                ) : undefined
              }
            />
          }
        />
      )}
      {!readOnly && (
        <RecordImportDialog object={info} open={importing} onOpenChange={setImporting} />
      )}
      {newButton && (
        <CreateRecordDialog
          object={info}
          open={creating}
          onOpenChange={setCreating}
          onCreated={(id) => {
            setCreating(false);
            navigate({ to: "/x/$object/$id", params: { object: info.name, id } });
          }}
        />
      )}
    </PageLayout>
  );
}
