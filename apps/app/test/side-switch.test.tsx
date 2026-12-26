// The switch of the one side menu (ADR 2700), read by every page's heading: off, the hook answers
// null and asks the host for nothing. So too on a page the shell refuses, which is drawn before
// the shell's context is made (no person in it).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let context: { user?: { id: string }; sideMenu?: boolean } = {};
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useRouteContext: () => context,
}));
const { myPlacesQuery, useSide } = await import("../src/lib/places.ts");

const side = { areas: [], add: [], bar: [], more: false, settings: null };
let client: QueryClient;

function Read() {
  return <>{JSON.stringify(useSide())}</>;
}

function answer(): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Read />
    </QueryClientProvider>,
  );
}

describe("the one side menu's switch", () => {
  beforeEach(() => {
    client = new QueryClient();
  });

  it("is off on a page the shell refuses, and asks for nothing", () => {
    context = {};
    expect(answer()).toBe("null");
    expect(client.getQueryCache().findAll({ type: "active" })).toEqual([]);
  });

  it("is off for a business that has not turned it on, whatever answer is kept", () => {
    context = { user: { id: "u1" }, sideMenu: false };
    client.setQueryData(myPlacesQuery("u1").queryKey, { side } as never);
    expect(answer()).toBe("null");
  });

  it("is the host's answer once on, and waits for it", () => {
    context = { user: { id: "u1" }, sideMenu: true };
    expect(answer()).toBe("&quot;loading&quot;");
    client.setQueryData(myPlacesQuery("u1").queryKey, { side } as never);
    expect(answer()).toContain("&quot;areas&quot;");
  });
});
