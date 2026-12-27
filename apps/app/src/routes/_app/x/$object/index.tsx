// Generic list page for an extension object (`/x/<extension>.<object>`): the same fixed header,
// live count, virtualised DataTable, FilterBuilder, ColumnPicker and saved views as core lists,
// driven by the field registry (schema.objects) and fed by record.list.

import type { ObjectDefinition } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { ListToolbar, PageFrameContext } from "@composable-os/ui/components/page-layout";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BoxIcon, DownloadIcon, EllipsisIcon, PlusIcon, UploadIcon } from "lucide-react";
import { useCallback, useContext, useMemo, useState } from "react";
import { toast } from "sonner";
import { useManualAutomations } from "#/components/automations/hooks";
import { AutomationBulkActions } from "#/components/automations/record-automations";
import { ColumnPicker } from "#/components/data-table/column-picker";
import {
  DataTable,
  type ListPage,
  type ListPageRequest,
  listFields,
  listQueryOptions,
} from "#/components/data-table/data-table";
import { EmptyState } from "#/components/empty-state";
import { CreateRecordDialog } from "#/components/fields/create-record-dialog";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { FilterBuilder } from "#/components/filter-builder/filter-builder";
import { RecordImportDialog } from "#/components/import/record-import-dialog";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { AssignByRules } from "#/components/list/assign-by-rules";
import { exportListCsv } from "#/components/list/export-csv";
import { RecordName } from "#/components/record/record-name";
import { ObjectViewBody, scrollFor, ViewTypeSwitcher } from "#/components/views/object-views";
import { SavedViewsMenu } from "#/components/views/saved-views-menu";
import {
  parseViewSearchLoose,
  searchToViewState,
  useViewState,
  type ViewDefaults,
  type ViewSearch,
} from "#/components/views/view-state";
import { useAddAsked } from "#/lib/back-trail";
import { countQueryOptions, useRecordCount } from "#/lib/count";
import { callOp } from "#/lib/operations";
import { errorMessage, readCached } from "#/lib/query";
import {
  type ObjectInfo,
  schemaObjectsQuery,
  toObjectDefinition,
  useSuspenseSchemaObjects,
} from "#/lib/schema";

type Row = Record<string, unknown> & { id: string };

/** What the list of one object shows by default and how it reads a page: the loader's and the page's. */
function listSetup(info: ObjectInfo) {
  const definition = toObjectDefinition(info);
  const available = [
    // The host's own bookkeeping (internal fields) is never a column (U14).
    ...info.fields
      .filter((f) => f.extension && !f.internal && !f.options?.snapshotOf)
      .map((f) => f.name),
    "createdAt",
    "updatedAt",
  ];
  const defaults: ViewDefaults = { sort: definition.defaultSort, columns: available.slice(0, 6) };
  const titleField = definition.titleField ?? "id";
  const fetchPage = async (input: ListPageRequest): Promise<ListPage<Row>> => {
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
  };
  return { definition, available, defaults, titleField, fetchPage };
}

const listKey = (object: string) => ["op", "record.list", object] as const;

export const Route = createFileRoute("/_app/x/$object/")({
  staticData: { pageWidth: "wide" },
  validateSearch: (search: Record<string, unknown>): ViewSearch => parseViewSearchLoose(search),
  // Rendered in the browser only: its data is read there, never in the server render (ADR 1250).
  ssr: false,
  loaderDeps: ({ search }) => ({ search }),
  // The objects (awaited: the page is drawn from them), then the first page and the count, warmed
  // on hover so the list opens with its rows.
  loader: async ({ context, params, deps }) => {
    const { objects } = await readCached(context.queryClient, schemaObjectsQuery());
    const info = objects.find((o) => o.name === params.object);
    if (!info) return;
    const { definition, available, defaults, titleField, fetchPage } = listSetup(info);
    const state = searchToViewState(definition, deps.search, defaults);
    void context.queryClient.ensureQueryData(countQueryOptions(info.name, state.filter));
    if (state.type !== "table") return;
    const { fields } = listFields(definition, state.columns, available, [titleField]);
    void context.queryClient.ensureInfiniteQueryData(
      listQueryOptions({
        queryKey: listKey(info.name),
        fetchPage,
        filter: state.filter,
        sort: state.sort,
        fields,
      }),
    );
  },
  component: ExtensionListPage,
});

function ExtensionListPage() {
  const { object: name } = Route.useParams();
  const object = useSuspenseSchemaObjects().data.objects.find((o) => o.name === name);
  if (!object) {
    return (
      <PageLayout title="Not found">
        <EmptyState
          icon={BoxIcon}
          title="This page isn’t here"
          description="What it listed may belong to an extension that was removed. Choose another page from the menu."
        />
      </PageLayout>
    );
  }
  return <ObjectList key={object.name} info={object} />;
}

function ObjectList({ info }: { info: ObjectInfo }) {
  const setup = useMemo(() => listSetup(info), [info]);
  const { available, defaults, fetchPage } = setup;
  const definition: ObjectDefinition = setup.definition;
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/x/$object/" });
  const setSearch = useCallback(
    (update: (current: ViewSearch) => ViewSearch) => navigate({ search: update, replace: true }),
    [navigate],
  );
  const view = useViewState({ object: definition, defaults, search, setSearch });
  const [creating, setCreating] = useState(false);
  // Add in the one side menu opens the list with its form open (ADR 2700).
  useAddAsked(() => setCreating(Boolean(info.byHand)));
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
      const noun = (rowCount === 1 ? info.label : (info.plural ?? info.label)).toLowerCase();
      if (truncated) toast.warning(`Exported the first ${rowCount} ${noun}`);
      else toast.success(`Exported ${rowCount} ${noun}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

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
  // A list the menu names goes by that name.
  const { name: named } = useContext(PageFrameContext);
  const count = useRecordCount(info.name, view.state.filter);
  const type = view.state.type;
  return (
    <PageLayout
      title={named?.label ?? plural}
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
          defaultLabel={`All ${plural.toLowerCase()}`}
          view={view}
        />
      }
      actions={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="List actions" disabled={exporting}>
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setImporting(true)}>
                <UploadIcon />
                Import CSV
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void onExport()}>
                <DownloadIcon />
                Export CSV
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Only an object that declares how one is made by hand has a New button (ADR 1050). */}
          {info.byHand && (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon />
              <span className="max-sm:sr-only">{info.byHand.label}</span>
            </Button>
          )}
        </>
      }
      toolbar={
        <ListToolbar
          className="w-full"
          filters={
            <>
              <FilterBuilder
                object={definition}
                value={view.state.filter}
                onChange={view.setFilter}
              />
            </>
          }
          views={
            <>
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
        />
      }
    >
      {type !== "table" ? (
        <ObjectViewBody info={info} view={view} />
      ) : (
        <DataTable<Row>
          object={definition}
          label={plural}
          queryKey={listKey(info.name)}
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
              title={`No ${plural.toLowerCase()} yet`}
              description={info.byHand?.help ?? undefined}
              action={
                info.byHand ? (
                  <Button onClick={() => setCreating(true)}>
                    <PlusIcon />
                    {info.byHand.label}
                  </Button>
                ) : undefined
              }
            />
          }
        />
      )}
      <RecordImportDialog object={info} open={importing} onOpenChange={setImporting} />
      <CreateRecordDialog
        object={info}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(ids) => {
          setCreating(false);
          // Several made at once are seen together, in the list.
          const [id] = ids;
          if (ids.length === 1 && id)
            navigate({ to: "/x/$object/$id", params: { object: info.name, id } });
        }}
      />
    </PageLayout>
  );
}
