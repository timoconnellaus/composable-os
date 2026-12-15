// The process's assistant threads and builder chats kept apart per client (stage 72 step 3): a
// client's environment reaches them only under its own scope or its draft's, and never what is the
// whole process's.
import { describe, expect, it } from "vitest";
import { ClientPartError, keepScopedApart } from "../src/client-bindings.ts";

function hub() {
  const calls: unknown[][] = [];
  return {
    calls,
    id: "process-1",
    entry: (scope: string, userId: string) => {
      calls.push(["entry", scope, userId]);
      return { scope, userId };
    },
    notice: (payload: string) => calls.push(["notice", payload]),
    closeAll: () => calls.push(["closeAll"]),
    size: () => calls.length,
  };
}

describe("keepScopedApart", () => {
  it("passes a call under the client's own scope or its draft's", () => {
    const real = hub();
    const kept = keepScopedApart(real, "gym-a" as never);
    expect(kept.entry("gym-a", "u1")).toEqual({ scope: "gym-a", userId: "u1" });
    expect(kept.entry("gym-a~draft", "u1")).toEqual({ scope: "gym-a~draft", userId: "u1" });
    expect(kept.id).toBe("process-1");
    expect(real.calls).toEqual([
      ["entry", "gym-a", "u1"],
      ["entry", "gym-a~draft", "u1"],
    ]);
  });

  it("refuses another client's scope and the process's own calls", () => {
    const real = hub();
    const kept = keepScopedApart(real, "gym-a" as never);
    expect(() => kept.entry("gym-b", "u1")).toThrow(ClientPartError);
    expect(() => kept.entry("gym-b~draft", "u1")).toThrow(ClientPartError);
    expect(() => kept.notice("gym-a 1")).toThrow(ClientPartError);
    expect(() => kept.closeAll()).toThrow(ClientPartError);
    expect(() => kept.size()).toThrow(ClientPartError);
    expect(real.calls).toEqual([]);
  });

  it("works frozen, as a client's environment holds it", () => {
    const real = Object.freeze(hub());
    const kept = Object.freeze(keepScopedApart(real, "gym-a" as never));
    expect(kept.entry("gym-a", "u1")).toEqual({ scope: "gym-a", userId: "u1" });
    expect(() => kept.entry("gym-b", "u1")).toThrow(ClientPartError);
  });
});
