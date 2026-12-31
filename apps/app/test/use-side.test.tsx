// Where a page reads the side menu from (ADR 2700): the host's answer, null until it is read. On a page
// the shell refuses, drawn before the shell's context is made (no person in it), it asks for nothing.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let context: { user?: { id: string } } = {};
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

describe("the side menu a page reads", () => {
  beforeEach(() => {
    client = new QueryClient();
  });

  it("is none on a page the shell refuses, and asks for nothing", () => {
    context = {};
    expect(answer()).toBe("null");
    expect(client.getQueryCache().findAll({ type: "active" })).toEqual([]);
  });

  it("is the host's answer, null until it is read", () => {
    context = { user: { id: "u1" } };
    expect(answer()).toBe("null");
    client.setQueryData(myPlacesQuery("u1").queryKey, { side } as never);
    expect(answer()).toContain("&quot;areas&quot;");
  });
});
