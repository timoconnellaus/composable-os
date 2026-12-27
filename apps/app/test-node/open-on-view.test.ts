// A link to a list that names only a saved view opens with what the view sets
// (src/components/views/list-reads.ts), and a filter then taken off it stays off.
import { QueryClient } from "@tanstack/react-query";
import { isRedirect } from "@tanstack/react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openOnItsView } from "../src/components/views/list-reads.ts";
import type { ViewSearch } from "../src/components/views/view-state.ts";

const DEFAULTS = {
  sort: { field: "name", direction: "asc" as const },
  columns: ["name", "email"],
};
const FILTER = { field: "status", op: "eq" as const, value: "member" };

function list() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
  const saved = (id: string, spec: object) => ({
    id,
    name: id,
    object: "person",
    spec: { type: "table", ...spec },
    shared: true,
    canEdit: true,
  });
  queryClient.setQueryData(
    ["saved-views", "person"],
    [
      saved("members", { filter: FILTER }),
      saved("plain", {}),
      saved("by-belt", { sort: { field: "belt", direction: "asc" } }),
      saved("members-by-belt", { filter: FILTER, sort: { field: "belt", direction: "asc" } }),
    ],
  );
  /** Where the loader sends the address on to, or null when it opens as it is. */
  return async (cause: "preload" | "enter" | "stay", search: ViewSearch) => {
    try {
      await openOnItsView(
        {
          context: { queryClient },
          cause,
          location: { pathname: "/people" },
          deps: { search },
        },
        "person",
        DEFAULTS,
        // The page's own reading drops a sort by a column a pack added.
        ({ sort, ...kept }) =>
          ({
            ...kept,
            ...(sort && !String(sort).includes("belt") ? { sort } : {}),
          }) as ViewSearch,
      );
      return null;
    } catch (sent) {
      if (!isRedirect(sent)) throw sent;
      return { to: sent.options.to, search: sent.options.search };
    }
  };
}

beforeEach(() => vi.stubGlobal("window", {}));
afterEach(() => vi.unstubAllGlobals());

const APPLIED = { to: "/people", search: { view: "members", filter: FILTER } };

it("opens on the view's filter, hovered, opened or come to from the whole list", async () => {
  const open = list();
  expect(await open("preload", { view: "members" })).toEqual(APPLIED);
  expect(await open("enter", { view: "members" })).toEqual(APPLIED);
  expect(await open("stay", {})).toBeNull();
  expect(await open("stay", { view: "members" })).toEqual(APPLIED);
});

it("leaves a filter off once a person takes it off the view", async () => {
  const open = list();
  await open("enter", { view: "members" });
  expect(await open("enter", { view: "members", filter: FILTER })).toBeNull();
  expect(await open("stay", { view: "members" })).toBeNull();
});

it("is not sent on, again and again, for a sort the page's address does not keep", async () => {
  const open = list();
  expect(await open("enter", { view: "by-belt" })).toBeNull();
  expect(await open("enter", { view: "members-by-belt" })).toEqual({
    to: "/people",
    search: { view: "members-by-belt", filter: FILTER },
  });
});

it("opens as it is with no view, a view that is gone or one that sets nothing", async () => {
  const open = list();
  expect(await open("enter", {})).toBeNull();
  expect(await open("enter", { view: "gone" })).toBeNull();
  expect(await open("enter", { view: "plain" })).toBeNull();
});
