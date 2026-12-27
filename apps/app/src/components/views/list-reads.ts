// What the page of an object's list reads as it opens (docs/ui-rules.md U54): the kinds of record,
// the list's saved views, its count, its first page of rows and who owns them. A board, a calendar
// or a gallery reads its own records and shows its own skeleton over them.
import type { ObjectDefinition } from "@composable-os/core/client";
import type { QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { countQueryOptions } from "#/lib/count";
import { type PageRead, read, readList, readQuery } from "#/lib/page-reads";
import { inBrowser, readCached } from "#/lib/query";
import { schemaObjectsQuery } from "#/lib/schema";
import { ALL_USERS_INPUT } from "#/lib/users-adapter";
import {
  type ListPage,
  type ListPageRequest,
  listFields,
  listQueryOptions,
} from "../data-table/data-table.tsx";
import { partOf, savedViewsQuery } from "./saved-views-menu.tsx";
import {
  type ViewDefaults,
  type ViewSearch,
  type ViewState,
  viewStateToSearch,
  wholeState,
} from "./view-state.ts";

export function listReads<Row>({
  definition,
  state,
  available,
  extraFields,
  queryKey,
  fetchPage,
}: {
  definition: ObjectDefinition;
  state: ViewState;
  /** The columns the list's operation returns, as the page gives its DataTable. */
  available: readonly string[];
  extraFields: readonly string[];
  queryKey: readonly unknown[];
  fetchPage: (request: ListPageRequest) => Promise<ListPage<Row>>;
}): (PageRead | false)[] {
  const { fields } = listFields(definition, state.columns, available, extraFields);
  return [
    readQuery(schemaObjectsQuery()),
    readQuery(savedViewsQuery(definition.name)),
    readQuery(countQueryOptions(definition.name, state.filter)),
    read("user.list", ALL_USERS_INPUT, { staleTime: 60_000 }),
    state.type === "table" &&
      readList(
        listQueryOptions({ queryKey, fetchPage, filter: state.filter, sort: state.sort, fields }),
      ),
  ];
}

/** The list and saved view on the page now, so a filter taken off a view is not put back. */
const openView = new WeakMap<QueryClient, string>();

/**
 * For a list's loader, first: an address that names only a saved view (`?view=`, a menu's entry or
 * a tab) becomes the one with that view's filter, sort and columns, so the page reads and shows
 * the view's rows and never the whole list before them.
 */
export async function openOnItsView(
  page: {
    context: { queryClient: QueryClient };
    cause: "preload" | "enter" | "stay";
    location: { pathname: string };
    deps: { search: ViewSearch };
  },
  object: string,
  defaults: ViewDefaults,
  /** The page's own reading of its address: a view may name a column the page does not show. */
  parse: (search: Record<string, unknown>) => ViewSearch,
): Promise<void> {
  if (!inBrowser()) return;
  const client = page.context.queryClient;
  const { pathname } = page.location;
  const { view, filter, sort, cols, vt, layout } = page.deps.search;
  const now = `${pathname} ${view ?? ""}`;
  const same = page.cause === "stay" && openView.get(client) === now;
  if (page.cause !== "preload") openView.set(client, now);
  if (!view || filter || sort || cols || vt || layout || same) return;
  // Without the saved views the list opens whole, and its menu says what went wrong.
  const views = await readCached(client, savedViewsQuery(object)).catch(() => []);
  const saved = views.find((one) => one.id === view);
  if (!saved) return;
  // Only what the address keeps: sent on with less, it would name only the view again, for ever.
  const sets = parse({ ...viewStateToSearch(wholeState(partOf(saved.spec), defaults), defaults) });
  if (!Object.keys(sets).length) return;
  throw redirect({
    to: pathname,
    search: { ...page.deps.search, ...sets },
    replace: true,
  } as never);
}
