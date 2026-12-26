// The first view of a page made of several lists (ADR 2700, point 15): everything the page holds,
// newest first, each line opening its record. What is in it, its columns and which field fills each
// are the menu's (`places.mine`'s `side`), read through the same `record.list` its own lists use,
// so a line is there only for whoever may read that list.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { FieldError } from "@composable-os/ui/components/field";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { cn } from "@composable-os/ui/lib/utils";
import { useInfiniteQuery, useQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BoxIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { RecordName } from "#/components/record/record-name";
import { moveState } from "#/lib/back-trail";
import { countQueryOptions } from "#/lib/count";
import { type MixedPage, mixedLines } from "#/lib/mixed-list";
import { callOp } from "#/lib/operations";
import { PUBLISH_STATE_LABEL } from "#/lib/publish-state";
import { errorMessage } from "#/lib/query";
import { type ObjectInfo, useSuspenseSchemaObjects } from "#/lib/schema";
import type { MySidePage, MySideTab } from "#/lib/side";
import { RouteLink } from "./route-link.tsx";

/** What a line says that is no field (SIDE_CELL_KIND and SIDE_CELL_RECORD, products/src). */
const KIND = "#kind";
const RECORD = "#record";
const PAGE = 50;

interface Source {
  key: string;
  info: ObjectInfo;
  view: NonNullable<MySideTab["view"]>;
  row: NonNullable<NonNullable<MySideTab["view"]>["row"]>;
}

interface Line {
  id: string;
  title: string | null;
  createdAt: string;
  values: Record<string, unknown>;
  source: Source;
}

/** The lists the page's lines come from. */
function useSources(page: MySidePage): Source[] {
  const { objects } = useSuspenseSchemaObjects().data;
  return page.tabs.flatMap((tab) => {
    const info = objects.find((o) => o.name === tab.view?.reads?.object);
    return tab.view?.row && info ? [{ key: tab.key, info, view: tab.view, row: tab.view.row }] : [];
  });
}

const fieldsOf = ({ row }: Source) =>
  [
    ...new Set(
      [row.name, ...Object.values(row.cells)].filter((f) => f && f !== KIND && f !== RECORD),
    ),
  ] as string[];

async function read(
  sources: readonly Source[],
  from: Record<string, string> | null,
): Promise<MixedPage<Line>> {
  const wanted = from ? sources.filter((s) => from[s.key]) : sources;
  const answers = await Promise.all(
    wanted.map((source) =>
      callOp("record.list", {
        object: source.info.name,
        ...(source.view.reads?.filter ? { filter: source.view.reads.filter } : {}),
        fields: fieldsOf(source),
        sort: { field: "createdAt", direction: "desc" },
        limit: PAGE,
        ...(from ? { cursor: from[source.key] } : {}),
      }),
    ),
  );
  const page: MixedPage<Line> = { lines: {}, next: {} };
  for (const [i, source] of wanted.entries()) {
    const answer = answers[i];
    page.lines[source.key] = (answer?.items ?? []).map((r) => ({
      id: r.id,
      title: r.title ?? null,
      createdAt: r.createdAt ?? "",
      values: r.values,
      source,
    }));
    if (answer?.nextCursor) page.next[source.key] = answer.nextCursor;
  }
  return page;
}

/** What one cell of a line says; null when it has nothing there. */
function cellOf(line: Line, column: string): ReactNode {
  const { info, row } = line.source;
  const said = row.cells[column];
  if (said === KIND) return row.kind;
  if (said === RECORD) return <RecordName info={info} record={line} />;
  const field = info.fields.find((f) => f.name === said);
  const value = said ? line.values[said] : null;
  if (!field || value === null || value === undefined || value === "") return null;
  if (field.name === "publishState") return PUBLISH_STATE_LABEL[String(value)] ?? String(value);
  return <FieldDisplay field={field} value={value} />;
}

function nameOf(line: Line): ReactNode {
  const { info, row } = line.source;
  const field = info.fields.find((f) => f.name === row.name);
  if (field && line.values[field.name]) {
    return <FieldDisplay field={field} value={line.values[field.name]} />;
  }
  return <RecordName info={info} record={line} />;
}

function AddTo({ sources, label }: { sources: readonly Source[]; label: string }) {
  const made = sources.flatMap((s) =>
    s.info.byHand ? [{ ...s, words: s.info.byHand.label }] : [],
  );
  const [only] = made;
  const link = (source: (typeof made)[number], children: ReactNode) => (
    <RouteLink route={`/x/${source.info.name}`} state={moveState({ add: true })}>
      {children}
    </RouteLink>
  );
  if (!only) return null;
  if (made.length === 1) {
    return (
      <Button asChild>
        {link(
          only,
          <>
            <PlusIcon />
            <span className="phone:sr-only">{only.words}</span>
          </>,
        )}
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          <PlusIcon />
          <span className="phone:sr-only">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {made.map((source) => (
          <DropdownMenuItem key={source.key} asChild>
            {link(source, source.words)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The name, a link to the record it is. */
function LineName({ line, className }: { line: Line; className?: string }) {
  return (
    <Link
      to="/x/$object/$id"
      params={{ object: line.source.info.name, id: line.id }}
      className={cn("font-medium hover:underline", className)}
    >
      {nameOf(line)}
    </Link>
  );
}

function Lines({
  lines,
  columns,
  label,
}: {
  lines: readonly Line[];
  columns: NonNullable<MySidePage["columns"]>;
  label: string;
}) {
  const phone = useIsMobile();
  const [first, ...rest] = columns;
  const keyOf = (line: Line) => `${line.source.key}:${line.id}`;
  if (phone) {
    return (
      <ItemGroup aria-label={label}>
        {lines.map((line) => (
          <Item key={keyOf(line)} role="listitem" size="sm" className="relative px-0">
            <ItemContent>
              <ItemTitle>
                {/* The whole line is the link's to press; what is read out is the name. */}
                <LineName line={line} className="after:absolute after:inset-0" />
              </ItemTitle>
              <ItemDescription className="flex flex-wrap items-center gap-x-1.5">
                {rest
                  .map((c) => ({ key: c.key, said: cellOf(line, c.key) }))
                  .filter((c) => c.said !== null)
                  .map((c, i) => (
                    <span key={c.key} className="inline-flex items-center gap-1.5">
                      {i > 0 && <span aria-hidden>·</span>}
                      {c.said}
                    </span>
                  ))}
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    );
  }
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          {[...(first ? [first] : []), ...rest].map((c) => (
            <TableHead key={c.key}>{c.label}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => (
          <TableRow key={keyOf(line)} className="h-12">
            <TableCell>
              <LineName line={line} />
            </TableCell>
            {rest.map((c) => (
              <TableCell key={c.key}>{cellOf(line, c.key)}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function MixedList({
  page,
  columns,
}: {
  page: MySidePage;
  columns: NonNullable<MySidePage["columns"]>;
}) {
  const sources = useSources(page);
  const list = useInfiniteQuery({
    // Under `record.list`, so what a write refreshes refreshes this too.
    queryKey: [
      "op",
      "record.list",
      "mixed",
      page.key,
      sources.map((s) => [s.info.name, s.view.reads?.filter ?? null, fieldsOf(s)]),
    ],
    queryFn: ({ pageParam }) => read(sources, pageParam),
    initialPageParam: null as Record<string, string> | null,
    getNextPageParam: (last) => (Object.keys(last.next).length ? last.next : undefined),
  });
  const counts = useQueries({
    queries: sources.map((s) => countQueryOptions(s.info.name, s.view.reads?.filter ?? undefined)),
  });
  const counted = counts.every((c) => c.data);
  const lines = mixedLines(list.data?.pages ?? []);
  return (
    <PageLayout
      title={page.label}
      count={
        <PageCount
          value={counted ? counts.reduce((sum, c) => sum + (c.data?.count ?? 0), 0) : undefined}
          capped={counts.some((c) => c.data?.capped)}
          isPending={counts.some((c) => c.isPending)}
          noun="in all"
        />
      }
      actions={page.add && <AddTo sources={sources} label={page.add} />}
    >
      {list.isError && !list.data ? (
        <ErrorState
          title="Couldn’t load this page"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : lines.length ? (
        <>
          <Lines lines={lines} columns={columns} label={page.label} />
          {list.isFetchNextPageError && (
            <div className="flex items-center gap-2 text-sm">
              <FieldError>Could not load more: {errorMessage(list.error)}</FieldError>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => void list.fetchNextPage({ cancelRefetch: false })}
              >
                Try again
              </Button>
            </div>
          )}
          {list.hasNextPage && !list.isFetchNextPageError && (
            <Button
              variant="outline"
              className="justify-self-center"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Show more
            </Button>
          )}
        </>
      ) : (
        <EmptyState icon={BoxIcon} title="Nothing here yet" />
      )}
    </PageLayout>
  );
}
