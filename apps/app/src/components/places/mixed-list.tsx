// The first view of a page made of several lists (ADR 2700, point 15): everything the page holds,
// by date, each line opening what it is about. What is in it, its columns and what fills each are
// the menu's (`places.mine`'s `side`); the reading is mixed-read.ts.

import { dateIn, dayWords, formatDay, todayIn } from "@composable-os/client";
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
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { LoadMore } from "@composable-os/ui/components/load-more";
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
import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BoxIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { ConversationMarks } from "#/components/inbox/labels";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { OwingMessageDialog } from "#/components/owing/message-dialog";
import { amountsWords, type Owing, triedWords } from "#/components/owing/words";
import { RecordName } from "#/components/record/record-name";
import { moveState } from "#/lib/back-trail";
import { countQueryOptions } from "#/lib/count";
import { formatDateTime, formatRelative } from "#/lib/format";
import { mixedLines } from "#/lib/mixed-list";
import { PUBLISH_STATE_LABEL } from "#/lib/publish-state";
import { errorMessage } from "#/lib/query";
import { recordTitle, recordTitleKey } from "#/lib/record-titles";
import type { FieldInfo } from "#/lib/schema";
import type { MySidePage } from "#/lib/side";
import {
  coreCount,
  fieldsOf,
  type Line,
  lineKind,
  lineWho,
  type RecordSource,
  readMixed,
  useSources,
} from "./mixed-read.ts";
import { RouteLink } from "./route-link.tsx";

/** What a line says that is no field (`SIDE_CELL_*`, products/src). */
const KIND = "#kind";
const RECORD = "#record";
const WHEN = "#when";
const AMOUNT = "#amount";
const ABOUT = "#about";
const ABOUT_LENGTH = 90;

type RecordLine = Extract<Line, { from: "records" }>;

/** The day, in a list oldest first; else how long ago. */
function When({ at, oldest }: { at: string; oldest: boolean }) {
  return (
    <time dateTime={at} title={formatDateTime(at)}>
      {oldest ? dayWords(dateIn(at), todayIn()) : formatRelative(at)}
    </time>
  );
}

/** What a line of the inbox is about: the subject, or a text's own words. */
const aboutOf = (line: Exclude<Line, { from: "records" }>): string | null => {
  if (line.from === "inbox") return line.conversation.subject;
  if (line.from === "texts") return line.text.last.body;
  const { owing } = line;
  const said = [
    [...new Set(owing.owed.map((debt) => debt.title).filter(Boolean))].join(", "),
    triedWords(owing),
    owing.messagedAt
      ? `Emailed ${formatDay(owing.messagedAt, { weekday: "short", year: false })}`
      : null,
  ];
  return said.filter(Boolean).join(" · ") || null;
};

/** What one cell of a line says; null when it has nothing there. */
function cellOf(line: Line, column: string, oldest: boolean): ReactNode {
  const said = line.source.row.cells[column];
  if (said === KIND) return lineKind(line);
  if (said === WHEN) return <When at={line.at} oldest={oldest} />;
  if (line.from !== "records") {
    if (said === ABOUT) {
      const about = aboutOf(line);
      // A long text is cut short, so on a phone what follows it on the line still shows.
      const words =
        about && about.length > ABOUT_LENGTH ? `${about.slice(0, ABOUT_LENGTH).trim()}…` : about;
      return words && <span className="md:block md:max-w-prose md:truncate">{words}</span>;
    }
    if (said !== AMOUNT || line.from !== "owing") return null;
    return <span className="tabular-nums">{amountsWords(line.owing.total)}</span>;
  }
  const { info } = line.source;
  if (said === RECORD) return <RecordName info={info} record={line} />;
  const field = info.fields.find((f) => f.name === said);
  const value = said ? line.values[said] : null;
  if (!field || value === null || value === undefined || value === "") return null;
  if (field.name === "publishState") return PUBLISH_STATE_LABEL[String(value)] ?? String(value);
  const to = relatedTo(field);
  if (to && typeof value === "string") return <RelatedName to={to} id={value} />;
  return <FieldDisplay field={field} value={value} />;
}

/** The object a field's one record is of; null, it holds no such thing. */
const relatedTo = (field: FieldInfo): string | null =>
  field.fieldType === "relation" ? String(field.options?.to ?? "") || null : null;

/** The name of a record a line is about, as words: the line itself is the link. */
function RelatedName({ to, id, line }: { to: string; id: string; line?: RecordLine }) {
  const title = useQuery({
    queryKey: recordTitleKey(to, id),
    queryFn: () => recordTitle(to, id),
    staleTime: 60_000,
    retry: false,
  });
  if (title.isPending) return null;
  // Gone, or not theirs to read: never its id (U14).
  return (
    title.data?.trim() ||
    (line ? <RecordName info={line.source.info} record={line} /> : "No longer here")
  );
}

function nameOf(line: Line): ReactNode {
  if (line.from !== "records") return lineWho(line);
  const { info, row } = line.source;
  const field = info.fields.find((f) => f.name === row.name);
  const value = field ? line.values[field.name] : null;
  if (field && typeof value === "string" && value) {
    const to = relatedTo(field);
    return to ? <RelatedName line={line} to={to} id={value} /> : value;
  }
  return <RecordName info={info} record={line} />;
}

function AddTo({ sources, label }: { sources: readonly RecordSource[]; label: string }) {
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

/** The name, a link to what the line is about. */
function LineName({ line, stretched }: { line: Line; stretched?: boolean }) {
  // On a phone the whole line is the link's to press; what is read out is the name.
  const className = cn("font-medium hover:underline", stretched && "after:absolute after:inset-0");
  const children = nameOf(line);
  if (line.from === "owing") {
    return (
      <Link
        to="/people/$id"
        params={{ id: line.id }}
        search={{ tab: "payments" }}
        className={className}
      >
        {children}
      </Link>
    );
  }
  if (line.from === "texts") {
    return (
      <Link to="/inbox/texts" search={{ person: line.id }} className={className}>
        {children}
      </Link>
    );
  }
  if (line.from === "inbox") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Link to="/inbox/$id" params={{ id: line.id }} className={className}>
          {children}
        </Link>
        <ConversationMarks conversation={line.conversation} />
      </span>
    );
  }
  const { info, screen } = line.source;
  if (screen) {
    return (
      <RouteLink route={screen} className={className}>
        {children}
      </RouteLink>
    );
  }
  return (
    <Link to="/x/$object/$id" params={{ object: info.name, id: line.id }} className={className}>
      {children}
    </Link>
  );
}

/** What can be done from a line without opening it: a reminder to someone who owes. */
function Remind({ line, onRemind }: { line: Line; onRemind: (owing: Owing) => void }) {
  if (line.from !== "owing") return null;
  return (
    <Button
      variant="outline"
      size="sm"
      // Over the line's own link on a phone, and big enough for a finger there.
      className="relative z-10 phone:h-11"
      aria-label={`Send reminder to ${line.owing.name}`}
      onClick={() => onRemind(line.owing)}
    >
      Send reminder
    </Button>
  );
}

function Lines({
  lines,
  columns,
  label,
  oldest,
  onRemind,
}: {
  lines: readonly Line[];
  columns: NonNullable<MySidePage["columns"]>;
  label: string;
  oldest: boolean;
  onRemind: (owing: Owing) => void;
}) {
  const phone = useIsMobile();
  const [first, ...rest] = columns;
  const remind = lines.some((line) => line.from === "owing");
  const keyOf = (line: Line) => `${line.source.key}:${line.id}`;
  if (phone) {
    return (
      <ItemGroup aria-label={label}>
        {lines.map((line) => (
          <Item key={keyOf(line)} role="listitem" size="sm" className="relative px-0">
            <ItemContent>
              <ItemTitle>
                <LineName line={line} stretched />
              </ItemTitle>
              <ItemDescription className="line-clamp-3 text-wrap">
                {rest
                  .map((c) => ({ key: c.key, said: cellOf(line, c.key, oldest) }))
                  .filter((c) => c.said !== null)
                  .map((c, i) => (
                    <span key={c.key}>
                      {i > 0 && <span aria-hidden> · </span>}
                      {c.said}
                    </span>
                  ))}
              </ItemDescription>
            </ItemContent>
            {line.from === "owing" && (
              <ItemActions>
                <Remind line={line} onRemind={onRemind} />
              </ItemActions>
            )}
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
          {remind && (
            <TableHead>
              <span className="sr-only">Send reminder</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => (
          <TableRow key={keyOf(line)} className="h-12">
            <TableCell>
              <LineName line={line} />
            </TableCell>
            {rest.map((c) => (
              <TableCell key={c.key}>{cellOf(line, c.key, oldest)}</TableCell>
            ))}
            {remind && (
              <TableCell className="text-right">
                <Remind line={line} onRemind={onRemind} />
              </TableCell>
            )}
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
  const { oldest } = page;
  const sources = useSources(page);
  const records = sources.filter((s): s is RecordSource => s.from === "records");
  const [writing, setWriting] = useState<Owing | null>(null);
  const list = useInfiniteQuery({
    // Under `record.list`, so what a record's write refreshes refreshes this too.
    queryKey: [
      "op",
      "record.list",
      "mixed",
      page.key,
      oldest,
      sources.map((s) =>
        s.from === "records" ? [s.info.name, s.filter, s.row.at, fieldsOf(s)] : s.from,
      ),
    ],
    queryFn: ({ pageParam }) => readMixed(sources, pageParam, oldest),
    initialPageParam: null as Record<string, string> | null,
    getNextPageParam: (last) => (Object.keys(last.next).length ? last.next : undefined),
    // What someone owes, and a message, change by writes of their own: never kept from before.
    refetchOnMount: "always",
  });
  const counts = useQueries({
    queries: records.map((s) => ({
      ...countQueryOptions(s.info.name, s.filter ?? undefined),
      // Asked again with the lines, so the two agree.
      refetchOnMount: "always" as const,
    })),
  });
  const pages = list.data?.pages ?? [];
  // The core pages' own lines are counted as they are read.
  const core = coreCount(pages);
  const unread = records.length < sources.length && !list.data;
  const counted = counts.every((c) => c.data) && !unread;
  const lines = mixedLines(pages, oldest);
  return (
    <PageLayout
      title={page.label}
      count={
        <PageCount
          value={
            counted ? counts.reduce((sum, c) => sum + (c.data?.count ?? 0), core.count) : undefined
          }
          capped={core.more || counts.some((c) => c.data?.capped)}
          isPending={counts.some((c) => c.isPending) || (unread && list.isPending)}
          noun="in all"
        />
      }
      actions={page.add && <AddTo sources={records} label={page.add} />}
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
          <Lines
            lines={lines}
            columns={columns}
            label={page.label}
            oldest={oldest}
            onRemind={setWriting}
          />
          {list.isFetchNextPageError && (
            <div className="flex items-center gap-2 text-sm">
              <FieldError>Could not load more: {errorMessage(list.error)}</FieldError>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage({ cancelRefetch: false })}
              >
                Try again
              </Button>
            </div>
          )}
          {list.hasNextPage && !list.isFetchNextPageError && (
            <LoadMore
              size="default"
              className="justify-self-center"
              fetching={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Show more
            </LoadMore>
          )}
        </>
      ) : (
        <EmptyState icon={BoxIcon} title="Nothing here yet" />
      )}
      {writing && (
        <OwingMessageDialog
          personId={writing.personId}
          name={writing.name}
          onClose={() => {
            setWriting(null);
            void list.refetch();
          }}
        />
      )}
    </PageLayout>
  );
}
