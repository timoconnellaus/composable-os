// The shell's reads (the session, the menu, the screens, the objects) are cached for minutes so a
// navigation does not ask the host again (ADR 1250). A write that can change them asks again at
// once, shown or not: the route guard reads them from the cache on the next navigation.
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { changesShell, invalidateAfterWrite, readCached, SESSION_KEY } from "../src/lib/query.ts";

function cached(client: QueryClient, queryKey: readonly unknown[], answers: unknown[]) {
  let calls = 0;
  const options = {
    queryKey,
    queryFn: async () => answers[Math.min(calls++, answers.length - 1)],
    staleTime: 5 * 60_000,
  };
  return {
    read: () => readCached(client, options),
    calls: () => calls,
  };
}

describe("the shell's cache", () => {
  it("asks for the session again after finishing setup, before the next navigation reads it", async () => {
    const client = new QueryClient();
    const session = cached(client, SESSION_KEY, [{ setupOpen: true }, { setupOpen: false }]);
    expect(await session.read()).toEqual({ setupOpen: true });
    await invalidateAfterWrite(client, "setup.finish");
    expect(await session.read()).toEqual({ setupOpen: false });
    expect(session.calls()).toBe(2);
  });

  it("waits for a new menu after an install, though no component shows it", async () => {
    const client = new QueryClient();
    const places = cached(client, ["op", "places.mine", "usr_1"], [["a"], ["a", "b"]]);
    await places.read();
    await invalidateAfterWrite(client, "extension.install");
    expect(await places.read()).toEqual(["a", "b"]);
  });

  it("keeps them over a write that cannot change them", async () => {
    const client = new QueryClient();
    const session = cached(client, SESSION_KEY, [{ user: "usr_1" }]);
    const places = cached(client, ["op", "places.mine", "usr_1"], [["a"]]);
    await Promise.all([session.read(), places.read()]);
    await invalidateAfterWrite(client, "person.update");
    await Promise.all([session.read(), places.read()]);
    expect([session.calls(), places.calls()]).toEqual([1, 1]);
    expect(changesShell("person.update")).toBe(false);
    expect(changesShell("user.updateRole")).toBe(true);
  });
});
