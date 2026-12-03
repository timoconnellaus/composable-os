// What the list and view parts' scenarios share (DataTable, FilterBuilder, ColumnPicker, the
// board, calendar and gallery, saved views): a page-shaped box for parts that fill and scroll a
// page body, the list view state held in the scenario rather than the URL, and fake keyset
// paging and filtering for the answers. (Menus a part keeps closed are opened with `Act`.)
import type { Filter, ObjectDefinition } from "@composable-os/core/client";
import { type ReactNode, useState } from "react";
import {
  useViewState,
  type ViewDefaults,
  type ViewSearch,
  type ViewState,
  type ViewStateApi,
  viewStateToSearch,
} from "#/components/views/view-state";

/** A fixed-height page body, as a list page gives a part that scrolls itself. */
export function PageBox({ height = 560, children }: { height?: number; children: ReactNode }) {
  return (
    <div className="flex flex-col overflow-hidden" style={{ height }}>
      {children}
    </div>
  );
}

/**
 * A list's view state held in the scenario: `useViewState` over local search params instead of
 * the URL, starting from `initial` (and the saved view `viewId`, when given).
 */
export function useLocalView(
  object: ObjectDefinition,
  defaults: ViewDefaults,
  initial: Partial<ViewState> = {},
  viewId?: string,
): ViewStateApi {
  const [search, setSearch] = useState<ViewSearch>(() => ({
    ...viewStateToSearch(
      {
        type: initial.type ?? "table",
        filter: initial.filter,
        sort: initial.sort ?? defaults.sort,
        columns: initial.columns ?? [...defaults.columns],
        layout: initial.layout ?? {},
      },
      defaults,
    ),
    ...(viewId ? { view: viewId } : {}),
  }));
  return useViewState({ object, defaults, search, setSearch });
}

/** One keyset page of `all`: the cursor is the next index. */
export function pageOf<T>(
  all: readonly T[],
  input: { cursor?: string; limit?: number },
): { items: T[]; nextCursor: string | null } {
  const start = input.cursor ? Number(input.cursor) : 0;
  const limit = input.limit ?? 50;
  const items = all.slice(start, start + limit);
  const next = start + limit;
  return { items, nextCursor: next < all.length ? String(next) : null };
}

/** Whether a record's values match filter JSON (the ops the views send; others match). */
export function matches(values: Record<string, unknown>, filter: Filter | undefined): boolean {
  if (!filter) return true;
  if ("and" in filter) return filter.and.every((f) => matches(values, f));
  if ("or" in filter) return filter.or.some((f) => matches(values, f));
  const v = values[filter.field];
  const w = filter.value as never;
  switch (filter.op) {
    case "eq":
      return v === w;
    case "neq":
      return v !== w;
    case "is_null":
      return v === null || v === undefined;
    case "is_not_null":
      return v !== null && v !== undefined;
    case "gte":
      return v !== null && v !== undefined && String(v) >= String(w);
    case "gt":
      return v !== null && v !== undefined && String(v) > String(w);
    case "lt":
      return v !== null && v !== undefined && String(v) < String(w);
    case "lte":
      return v !== null && v !== undefined && String(v) <= String(w);
    case "contains":
      return String(v ?? "")
        .toLowerCase()
        .includes(String(w).toLowerCase());
    default:
      return true;
  }
}
