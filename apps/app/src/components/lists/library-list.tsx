// A `library` object's list (and a `sold` object's catalogue) is its library (stage 86 Part G;
// L1 to L7): a search over the title, a filter for each select, relation and yes/no field with
// how many records each value has (L1), the picture as a thumbnail where it has one (L2), and
// rows that say enough to pick one: a record opens in the expanded sheet beside the list, which
// stays put (L3; a sold object opens its page, its editor's place). Each row has Duplicate and
// Archive (or Bring back) in its menu (L4), the sheet "Used in" (L5); an empty library says what
// it is for and offers the first one (L6). The table (`?table=1`) brings many in, exports and
// changes many at once (L7). Counts are the host's (`record.groups`, `record.count`) under the
// search and the other filters' choices. Words from the app's message file (U32).
import type { Filter } from "@composable-os/core/client";
import { ARCHIVED_FIELD } from "@composable-os/sdk";
import { Avatar, AvatarFallback, AvatarImage } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Input } from "@composable-os/ui/components/input";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { useQueries } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ChevronDownIcon,
  CopyIcon,
  EllipsisIcon,
  LibraryIcon,
  PlusIcon,
  SearchIcon,
  TableIcon,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { HrefLink } from "#/components/href-link";
import { useMessages } from "#/lib/messages";
import { useOpenParam } from "#/lib/open-param";
import { callOp } from "#/lib/operations";
import { opKey, useInfiniteOp, useOp } from "#/lib/query";
import { type ObjectInfo, recordHref } from "#/lib/schema";
import { useDebounced } from "#/lib/use-debounced";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PageCount, PageLayout } from "../layout/page-layout.tsx";
import {
  isArchived,
  type LibraryRecord,
  LibrarySheet,
  useLibraryActions,
} from "./library-sheet.tsx";
import {
  type Chosen,
  choicesOf,
  type Facet,
  type FacetCount,
  facetCounts,
  facetsOf,
  type LibraryQuery,
  libraryFilter,
  NONE,
  pictureField,
  thumbnailOf,
} from "./list-model.ts";

const PAGE = 50;

/** A related record's name, read once and kept a minute. */
function RelationName({ to, id }: { to: string; id: string }) {
  const read = useOp("record.get", { object: to, id }, { staleTime: 60_000, retry: false });
  return <>{read.data?.title ?? ""}</>;
}

/** One value of a facet, in words. */
function FacetValue({ facet, value }: { facet: Facet; value: string }) {
  const t = useMessages("app");
  if (value === NONE) return <>{t("library.none")}</>;
  if (facet.kind === "boolean") return <>{t(value === "true" ? "library.yes" : "library.no")}</>;
  if (facet.kind === "select") {
    return <>{choicesOf(facet.field).find((c) => c.value === value)?.label ?? value}</>;
  }
  return <RelationName to={facet.to ?? ""} id={value} />;
}

/** One read of a facet's counts. */
interface FacetRead {
  facet: string;
  groups: { value: string | null; count: number }[];
}

/** The host's counts of each facet's values, under the search and the other facets' choices. */
function useFacetCounts(info: ObjectInfo, facets: readonly Facet[], query: LibraryQuery) {
  const reads = facets.flatMap((facet) => {
    const filter = libraryFilter(info, query, facet.field.name);
    if (facet.kind === "boolean") {
      const name = facet.field.name;
      const sides: [string, Filter][] = [
        ["true", { field: name, op: "eq", value: true }],
        [
          "false",
          {
            or: [
              { field: name, op: "neq", value: true },
              { field: name, op: "is_null" },
            ],
          },
        ],
      ];
      return sides.map(([value, side]) => {
        const input = { object: info.name, filter: filter ? { and: [filter, side] } : side };
        return {
          queryKey: opKey("record.count", input),
          queryFn: async (): Promise<FacetRead> => {
            const answer = await callOp("record.count", input);
            return { facet: name, groups: [{ value, count: answer.count }] };
          },
          staleTime: 30_000,
        };
      });
    }
    const input = {
      object: info.name,
      groupBy: facet.field.name,
      ...(filter ? { filter } : {}),
    };
    return [
      {
        queryKey: opKey("record.groups", input),
        queryFn: async (): Promise<FacetRead> => {
          const answer = await callOp("record.groups", input);
          return { facet: facet.field.name, groups: answer.groups };
        },
        staleTime: 30_000,
      },
    ];
  });
  const results = useQueries({ queries: reads });
  const byFacet = new Map<string, { value: string | null; count: number }[]>();
  for (const result of results) {
    if (!result.data) continue;
    const { facet, groups } = result.data;
    byFacet.set(facet, [...(byFacet.get(facet) ?? []), ...groups]);
  }
  return byFacet;
}

function FacetMenu({
  facet,
  counts,
  chosen,
  onChange,
}: {
  facet: Facet;
  counts: FacetCount[];
  chosen: readonly string[];
  onChange: (values: string[]) => void;
}) {
  const t = useMessages("app");
  if (!counts.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={chosen.length ? "secondary" : "outline"}
          size="sm"
          className="max-sm:h-11"
          data-testid={`facet-${facet.field.name}`}
        >
          {chosen.length
            ? t("library.facet", { field: facet.field.label, count: chosen.length })
            : facet.field.label}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        {counts.map(({ value, count }) => (
          <DropdownMenuCheckboxItem
            key={value || "none"}
            checked={chosen.includes(value)}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(on) =>
              onChange(on ? [...chosen, value] : chosen.filter((v) => v !== value))
            }
          >
            <span className="flex-1 truncate">
              <FacetValue facet={facet} value={value} />
            </span>
            <span className="ml-4 text-xs text-muted-foreground tabular-nums">{count}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LibraryRow({
  info,
  facets,
  record,
  onOpen,
  onDuplicated,
}: {
  info: ObjectInfo;
  facets: readonly Facet[];
  record: LibraryRecord;
  onOpen: () => void;
  onDuplicated: (id: string) => void;
}) {
  const t = useMessages("app");
  const actions = useLibraryActions(info);
  const picture = pictureField(info);
  const thumbnail = picture ? thumbnailOf(record.values[picture.name]) : null;
  const shown = facets
    .filter((f) => {
      const v = record.values[f.field.name];
      return f.kind === "boolean" ? v === true : typeof v === "string" && v !== "";
    })
    .slice(0, 3);
  const archived = isArchived(record);
  return (
    <li className="flex min-h-14 items-center gap-2 border-t px-2 first:border-t-0 sm:px-3">
      <Button
        variant="ghost"
        className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-3 px-1 py-2 text-left font-normal whitespace-normal hover:bg-transparent"
        onClick={onOpen}
        data-testid="library-row"
      >
        {picture && (
          <Avatar className="size-10 shrink-0 rounded-md">
            {thumbnail && <AvatarImage src={thumbnail} alt="" className="object-cover" />}
            <AvatarFallback className="rounded-md text-xs">
              {record.title.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}
        <span className="grid min-w-0 gap-0.5">
          <span className="text-sm font-medium break-words">{record.title}</span>
          {shown.length > 0 && (
            <span className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
              {shown.map((facet, i) => (
                <span key={facet.field.name}>
                  {i > 0 && "· "}
                  {facet.kind === "boolean" ? (
                    facet.field.label
                  ) : (
                    <FacetValue facet={facet} value={String(record.values[facet.field.name])} />
                  )}
                </span>
              ))}
            </span>
          )}
        </span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:size-11"
            aria-label={t("library.more", { title: record.title })}
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={async () => {
              const id = await actions.duplicate(record);
              if (id) onDuplicated(id);
            }}
          >
            <CopyIcon />
            {t("library.duplicate")}
          </DropdownMenuItem>
          {archived ? (
            <DropdownMenuItem onSelect={() => void actions.unarchive(record)}>
              <ArchiveRestoreIcon />
              {t("library.unarchive")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => void actions.archive(record)}>
              <ArchiveIcon />
              {t("library.archive")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function LibraryList({
  info,
  extra,
  newButton,
  tableHref,
}: {
  info: ObjectInfo;
  /** The URL's filter (a "Used in" link). */
  extra?: Filter | undefined;
  newButton?: { label: string; onClick: () => void } | undefined;
  tableHref: string;
}) {
  const t = useMessages("app");
  const router = useRouter();
  const facets = useMemo(() => facetsOf(info), [info]);
  const [typed, setTyped] = useState("");
  const search = useDebounced(typed, 250);
  const [chosen, setChosen] = useState<Chosen>({});
  const [archived, setArchived] = useState(false);
  const query: LibraryQuery = { search, chosen, archived, extra };
  const filter = libraryFilter(info, query);
  // `record.list` leaves archived records out by itself; its filter says which to read.
  const listed = useInfiniteOp("record.list", {
    object: info.name,
    limit: PAGE,
    archived: archived ? "only" : "hide",
    ...(filter ? { filter } : {}),
    ...(info.titleField ? { sort: { field: info.titleField, direction: "asc" as const } } : {}),
  });
  const total = useOp("record.count", { object: info.name, ...(filter ? { filter } : {}) });
  const counts = useFacetCounts(info, facets, query);
  const { open, setOpen } = useOpenParam();
  const things = (info.plural ?? info.label).toLowerCase();
  const thing = info.label.toLowerCase();
  const rows: LibraryRecord[] = useMemo(
    () =>
      (listed.data?.pages ?? []).flatMap((page) =>
        page.items.map((r) => ({ id: r.id, title: r.title ?? "", values: r.values })),
      ),
    [listed.data],
  );
  const filtered = Boolean(search.trim()) || Object.values(chosen).some((v) => v.length > 0);
  const opensPage = info.role === "sold";
  const openRecord = (id: string) => {
    if (opensPage) void router.navigate({ href: recordHref(info.name, id) });
    else setOpen(id);
  };
  const opened =
    open && !opensPage
      ? (rows.find((r) => r.id === open) ?? { id: open, title: "", values: {} })
      : null;
  const clear = () => {
    setTyped("");
    setChosen({});
  };

  let body: ReactNode;
  if (listed.isPending) {
    body = (
      <div className="grid gap-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  } else if (listed.isError) {
    body = (
      <ErrorState
        title={t("library.error", { things })}
        error={listed.error}
        onRetry={() => void listed.refetch()}
      />
    );
  } else if (!rows.length) {
    body = filtered ? (
      <EmptyState
        icon={SearchIcon}
        title={t("library.noMatch", { things })}
        description={t("library.noMatchHelp")}
        action={
          <Button variant="outline" onClick={clear}>
            {t("library.clear")}
          </Button>
        }
      />
    ) : archived ? (
      <EmptyState
        icon={ArchiveIcon}
        title={t("library.emptyArchived")}
        description={t("library.emptyArchivedHelp", { thing })}
      />
    ) : (
      <EmptyState
        icon={LibraryIcon}
        title={t("library.empty", { things })}
        description={t("library.emptyHelp", { thing })}
        action={
          newButton ? (
            <Button onClick={newButton.onClick}>
              <PlusIcon />
              {newButton.label}
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    body = (
      <div className="grid gap-3">
        <ul className="rounded-lg border bg-card" aria-label={info.plural ?? info.label}>
          {rows.map((record) => (
            <LibraryRow
              key={record.id}
              info={info}
              facets={facets}
              record={record}
              onOpen={() => openRecord(record.id)}
              onDuplicated={openRecord}
            />
          ))}
        </ul>
        {listed.hasNextPage && (
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={listed.isFetchingNextPage}
            onClick={() => void listed.fetchNextPage()}
          >
            {t("library.showMore")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <PageLayout
      title={info.plural ?? info.label}
      width="lg"
      count={
        <PageCount
          value={total.data?.count}
          capped={total.data?.capped}
          isPending={total.isPending}
          noun={things}
        />
      }
      actions={
        <>
          <Button variant="outline" size="icon" asChild>
            <HrefLink href={tableHref} aria-label={t("list.tableHelp", { thing })}>
              <TableIcon />
            </HrefLink>
          </Button>
          {newButton && (
            <Button onClick={newButton.onClick}>
              <PlusIcon />
              <span className="max-sm:sr-only">{newButton.label}</span>
            </Button>
          )}
        </>
      }
      toolbar={
        <div className="grid w-full gap-2">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={t("library.search", { things })}
              aria-label={t("library.search", { things })}
              className="pl-8 max-sm:h-11"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {facets.map((facet) => (
              <FacetMenu
                key={facet.field.name}
                facet={facet}
                chosen={chosen[facet.field.name] ?? []}
                counts={facetCounts(
                  facet,
                  counts.get(facet.field.name) ?? [],
                  chosen[facet.field.name] ?? [],
                )}
                onChange={(values) => setChosen((c) => ({ ...c, [facet.field.name]: values }))}
              />
            ))}
            {info.fields.some((f) => f.name === ARCHIVED_FIELD) && (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={archived ? "archived" : "current"}
                onValueChange={(next) => next && setArchived(next === "archived")}
                aria-label={t("library.show")}
                className="ml-auto"
              >
                <ToggleGroupItem value="current" className="max-sm:h-11 px-3">
                  {t("library.inUse")}
                </ToggleGroupItem>
                <ToggleGroupItem value="archived" className="max-sm:h-11 px-3">
                  {t("library.archived")}
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          </div>
        </div>
      }
    >
      {body}
      {opened && (
        <LibrarySheet
          key={opened.id}
          info={info}
          record={opened}
          onClose={() => setOpen(null)}
          onOpenRecord={openRecord}
        />
      )}
    </PageLayout>
  );
}
