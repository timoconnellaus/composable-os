// Which of the plain links a pack's screen draws are the app's own pages (ADR 2900,
// src/components/in-app-links.tsx). The rest are left to the browser.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pageOfLink } from "../src/components/in-app-links.tsx";

/** As much of an element as is asked for: a link, or what is inside one. */
class FakeElement {
  constructor(
    private readonly attributes: Record<string, string> | null,
    readonly target = "",
  ) {}
  closest() {
    return this.attributes ? this : null;
  }
  getAttribute(name: string) {
    return this.attributes?.[name] ?? null;
  }
  hasAttribute(name: string) {
    return name in (this.attributes ?? {});
  }
}

beforeEach(() => {
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("window", { location: { origin: "https://staff.example.com" } });
});
afterEach(() => vi.unstubAllGlobals());

function app() {
  const root = createRootRoute();
  const shell = createRoute({ getParentRoute: () => root, id: "/_app" });
  const person = createRoute({ getParentRoute: () => shell, path: "/people/$id" });
  const book = createRoute({ getParentRoute: () => root, path: "/book/$id" });
  return createRouter({
    routeTree: root.addChildren([shell.addChildren([person]), book]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
}

const link = (attributes: Record<string, string>, target?: string) =>
  new FakeElement(attributes, target) as unknown as EventTarget;

it("knows a link to one of the app's pages, with what its address asks for", () => {
  const router = app();
  expect(pageOfLink(router, link({ href: "/people/1?tab=notes" }))).toBe("/people/1?tab=notes");
  expect(pageOfLink(router, link({ href: "/people/1" }, "_self"))).toBe("/people/1");
});

it("leaves every other link to the browser", () => {
  const router = app();
  for (const other of [
    link({ href: "https://example.com/people/1" }),
    link({ href: "//example.com/people/1" }),
    link({ href: "mailto:a@example.com" }),
    link({ href: "#top" }),
    link({ href: "/people/1" }, "_blank"),
    link({ href: "/people/1", download: "" }),
    link({ href: "/media/picture.png" }),
    link({ href: "/book/1" }),
    new FakeElement(null) as unknown as EventTarget,
  ])
    expect(pageOfLink(router, other)).toBeNull();
});
