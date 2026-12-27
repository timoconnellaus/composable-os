// The page behind a link known only at run time is fetched with what its address asks for
// (src/lib/preload-href.ts, ADR 2900): `/s/bookings/desk?record=1` is a page and a record, not a
// page of that name.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { preloadPage } from "../src/lib/preload-href.ts";

function app() {
  const fetched: unknown[] = [];
  const root = createRootRoute();
  const screen = createRoute({
    getParentRoute: () => root,
    path: "/s/$pack/$screen",
    validateSearch: (search: Record<string, unknown>): { record?: string } =>
      typeof search.record === "string" ? { record: search.record } : {},
    loaderDeps: ({ search }) => ({ record: search.record }),
    loader: ({ params, deps, cause }) => {
      fetched.push({ ...params, ...deps, cause });
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([screen]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return { router, fetched };
}

describe("fetching the page behind a link", () => {
  it("fetches the page with what its address asks for", async () => {
    const { router, fetched } = app();
    await preloadPage(router, "/s/bookings/desk?record=abc");
    expect(fetched).toEqual([
      { pack: "bookings", screen: "desk", record: "abc", cause: "preload" },
    ]);
  });

  it("fetches nothing for a mail link, another site or no address", async () => {
    const { router, fetched } = app();
    for (const href of [
      "mailto:a@example.com",
      "https://example.com/s/a/b",
      "//example.com/s/a/b",
      undefined,
    ]) {
      await preloadPage(router, href);
    }
    expect(fetched).toEqual([]);
  });
});
