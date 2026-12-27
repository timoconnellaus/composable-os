// What the page of an object's list reads as it opens (docs/ui-rules.md U54): the kinds of record,
// the list's saved views, its count, its first page of rows and who owns them. A board, a calendar
// or a gallery reads its own records and shows its own skeleton over them.
import type { ObjectDefinition } from "@composable-os/core/client";
import { countQueryOptions } from "#/lib/count";
import { type PageRead, read, readList, readQuery } from "#/lib/page-reads";
import { schemaObjectsQuery } from "#/lib/schema";
import { ALL_USERS_INPUT } from "#/lib/users-adapter";
import {
  type ListPage,
  type ListPageRequest,
  listFields,
  listQueryOptions,
} from "../data-table/data-table.tsx";
import { savedViewsQuery } from "./saved-views-menu.tsx";
import type { ViewState } from "./view-state.ts";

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
