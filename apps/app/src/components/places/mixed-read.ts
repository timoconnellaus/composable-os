// What a page's first view reads (ADR 2700, point 15): a list's records through `record.list`, who
// owes money through `owing.list`, and the inbox's conversations and texts through their own
// reads, so a line is there only for whoever may read it.
import type { CoreOutput } from "@composable-os/core";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { useTextsAccess } from "#/components/inbox/access";
import { CHANNEL_LABELS, type Conversation, conversationWho } from "#/components/inbox/labels";
import type { Owing } from "#/components/owing/words";
import { countQueryOptions } from "#/lib/count";
import type { MixedPage } from "#/lib/mixed-list";
import { callOp } from "#/lib/operations";
import { EACH_OPENING_MS } from "#/lib/query";
import { type ObjectInfo, useSuspenseSchemaObjects } from "#/lib/schema";
import type { MySidePage, MySideTab } from "#/lib/side";

const PAGE = 50;
const TEXTS = 200;

type View = NonNullable<MySideTab["view"]>;
type Row = NonNullable<View["row"]>;

export interface RecordSource {
  from: "records";
  key: string;
  info: ObjectInfo;
  row: Row;
  filter: NonNullable<View["reads"]>["filter"];
  /** The screen its lines open; null, each opens its own record. */
  screen: string | null;
}
export interface CoreSource {
  from: "owing" | "inbox" | "texts";
  key: string;
  row: Row;
}
export type Source = RecordSource | CoreSource;

type Text = CoreOutput<"text.people">["items"][number];

interface Shared {
  id: string;
  /** The date it stands in the list by. */
  at: string;
}
export type Line = Shared &
  (
    | {
        from: "records";
        source: RecordSource;
        title: string | null;
        values: Record<string, unknown>;
      }
    | { from: "owing"; source: CoreSource; owing: Owing }
    | { from: "inbox"; source: CoreSource; conversation: Conversation }
    | { from: "texts"; source: CoreSource; text: Text }
  );

/** Who a core page's line is about, and what one of it is called. */
export const lineWho = (line: Exclude<Line, { from: "records" }>): string =>
  line.from === "owing"
    ? line.owing.name
    : line.from === "texts"
      ? line.text.person.name
      : conversationWho(line.conversation);
export const lineKind = (line: Line): string =>
  line.from === "texts"
    ? "Text"
    : line.from === "inbox"
      ? CHANNEL_LABELS[line.conversation.channel]
      : line.source.row.kind;

/** The lists the page's lines come from. */
export function useSources(page: MySidePage): Source[] {
  return sourcesOf(page, useSuspenseSchemaObjects().data.objects, useTextsAccess().reads);
}

/** The same, for the page's loader. */
export function sourcesOf(
  page: MySidePage,
  objects: readonly ObjectInfo[],
  texts: boolean,
): Source[] {
  return page.tabs.flatMap((tab): Source[] => {
    const { key, view } = tab;
    if (!view?.row) return [];
    const { row } = view;
    if (view.core === "owing") return [{ from: "owing", key, row }];
    if (view.core === "inbox") {
      const inbox: Source = { from: "inbox", key, row };
      return texts ? [inbox, { from: "texts", key: `${key}:texts`, row }] : [inbox];
    }
    const info = objects.find((o) => o.name === view.reads?.object);
    if (!info || !view.reads) return [];
    const part = tab.parts[0];
    return [
      {
        from: "records",
        key,
        info,
        row,
        filter: view.reads.filter,
        screen: part?.kind === "screen" ? part.route : null,
      },
    ];
  });
}

export const fieldsOf = ({ row }: RecordSource): string[] => [
  ...new Set(
    [row.name, row.at === "createdAt" ? null : row.at, ...Object.values(row.cells)].filter(
      (f): f is string => Boolean(f) && !f?.startsWith("#"),
    ),
  ),
];

interface Read {
  lines: Line[];
  next?: string | null;
}

async function readRecords(
  source: RecordSource,
  cursor: string | undefined,
  oldest: boolean,
): Promise<Read> {
  const { at } = source.row;
  const answer = await callOp("record.list", {
    object: source.info.name,
    ...(source.filter ? { filter: source.filter } : {}),
    fields: fieldsOf(source),
    sort: { field: at, direction: oldest ? "asc" : "desc" },
    limit: PAGE,
    ...(cursor ? { cursor } : {}),
  });
  const lines = answer.items.map((r): Line => {
    const when = at === "createdAt" ? r.createdAt : r.values[at];
    const title = r.title ?? null;
    return {
      from: "records",
      id: r.id,
      at: String(when ?? ""),
      title,
      values: r.values,
      source,
    };
  });
  return { lines, next: answer.nextCursor };
}

async function readCore(source: CoreSource, cursor: string | undefined): Promise<Read> {
  if (source.from === "owing") {
    const { people } = await callOp("owing.list", {});
    return {
      lines: people.map((owing) => ({
        from: "owing",
        id: owing.personId,
        at: owing.since,
        owing,
        source,
      })),
    };
  }
  if (source.from === "texts") {
    const { items } = await callOp("text.people", { limit: TEXTS });
    return {
      lines: items.map((text) => ({
        from: "texts",
        id: text.person.id,
        at: text.last.occurredAt,
        text,
        source,
      })),
    };
  }
  const answer = await callOp("inbox.list", { limit: PAGE, ...(cursor ? { cursor } : {}) });
  return {
    lines: answer.items.map((conversation) => ({
      from: "inbox",
      id: conversation.id,
      at: conversation.lastInboundAt ?? conversation.openedAt,
      conversation,
      source,
    })),
    next: answer.nextCursor,
  };
}

/** The next lines of each list, or the first where `from` is null. */
export async function readMixed(
  sources: readonly Source[],
  from: Record<string, string> | null,
  oldest: boolean,
): Promise<MixedPage<Line>> {
  const wanted = from ? sources.filter((s) => from[s.key]) : sources;
  const answers = await Promise.all(
    wanted.map((source) => {
      const cursor = from?.[source.key];
      return source.from === "records"
        ? readRecords(source, cursor, oldest)
        : readCore(source, cursor);
    }),
  );
  const page: MixedPage<Line> = { lines: {}, next: {} };
  for (const [i, source] of wanted.entries()) {
    const answer = answers[i];
    page.lines[source.key] = answer?.lines ?? [];
    if (answer?.next) page.next[source.key] = answer.next;
  }
  return page;
}

/** The page's lines, shared with its loader. */
export function mixedQuery({ key, oldest }: MySidePage, sources: readonly Source[]) {
  return infiniteQueryOptions({
    // Under `record.list`, so what a record's write refreshes refreshes this too.
    queryKey: [
      "op",
      "record.list",
      "mixed",
      key,
      oldest,
      sources.map((s) =>
        s.from === "records" ? [s.info.name, s.filter, s.row.at, fieldsOf(s)] : s.from,
      ),
    ],
    queryFn: ({ pageParam }) => readMixed(sources, pageParam, oldest),
    initialPageParam: null as Record<string, string> | null,
    getNextPageParam: (last) => (Object.keys(last.next).length ? last.next : undefined),
    // What someone owes, and a message, change by writes of their own: never kept from before.
    staleTime: EACH_OPENING_MS,
  });
}

/** A source's own count, asked again with the lines, so the two agree. */
export const mixedCountQuery = (source: RecordSource) => ({
  ...countQueryOptions(source.info.name, source.filter ?? undefined),
  staleTime: EACH_OPENING_MS,
});

/** How many lines the core reads have so far, and whether there are more than that. */
export function coreCount(pages: readonly MixedPage<Line>[]): { count: number; more: boolean } {
  const lines = pages
    .flatMap((page) => Object.values(page.lines).flat())
    .filter((line) => line.from !== "records");
  const next = pages.at(-1)?.next ?? {};
  return {
    count: lines.length,
    more:
      lines.some((line) => next[line.source.key]) ||
      lines.filter((line) => line.from === "texts").length >= TEXTS,
  };
}
