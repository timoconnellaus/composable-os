// @vitest-environment happy-dom
// The builder's working copy as a screen uses it (`useWorkingCopy`): leaving the screen at once, a
// second tab and a connection that comes back (findings 6 to 8).
import { NetworkError } from "@composable-os/client";
import { QueryClient, QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { act, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  createProgramsHooks,
  type Layout,
  layoutEdits,
  PROGRAMS_HOOKS_CALL,
  type ProgramsHooks,
  SAVE_AFTER_MS,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Copy = ReturnType<ProgramsHooks["useWorkingCopy"]>;

let reachable = true;
let tick = 1;
let record = { values: {} as Record<string, unknown>, updatedAt: "" };
const saved = (values: Record<string, unknown>) => {
  record = {
    values: { ...record.values, ...values },
    updatedAt: `2026-01-01T00:00:00.00${tick++}Z`,
  };
  return record;
};
const names = () => (record.values.layout as Layout).weeks[0]?.sessions.map((s) => s.name);

const client = {
  operations: Object.fromEntries(PROGRAMS_HOOKS_CALL.useWorkingCopy.map((n) => [n, true])),
  query: (name: string, input: unknown) => ({
    queryKey: [name, input],
    queryFn: async () => structuredClone(record),
  }),
  mutation: (name: string) => ({
    networkMode: "always" as const,
    mutationKey: [name],
    mutationFn: async (input: { values: Record<string, unknown>; unchangedSince?: string }) => {
      if (!reachable) throw new NetworkError("Could not reach the host");
      if (input.unchangedSince && input.unchangedSince !== record.updatedAt)
        throw Object.assign(new Error("Changed"), {
          code: "conflict",
          details: { reason: "changed_meanwhile" },
        });
      return structuredClone(saved(structuredClone(input.values)));
    },
  }),
};

function Screen({ hooks, show }: { hooks: ProgramsHooks; show: (copy: Copy) => void }) {
  show(hooks.useWorkingCopy("pgm_1"));
  return null;
}

/** One tab with the program open. */
async function openTab() {
  // biome-ignore lint/suspicious/noExplicitAny: the operations a working copy calls, and no others.
  const hooks = createProgramsHooks({ useQuery, useMutation, useState, useEffect } as any, client);
  let copy = null as Copy | null;
  const root = createRoot(document.createElement("div"));
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Screen
          hooks={hooks as unknown as ProgramsHooks}
          show={(now) => {
            copy = now;
          }}
        />
      </QueryClientProvider>,
    ),
  );
  await wait(1);
  return {
    copy: () => copy as Copy,
    name: (session: number, name: string) =>
      act(async () => {
        const now = copy as Copy;
        now.change(layoutEdits.setSession(now.layout as Layout, { week: 0, session }, { name }));
      }),
    leave: () => act(async () => root.unmount()),
  };
}
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  reachable = true;
  window.sessionStorage.clear();
  saved({
    title: "Strength",
    guidance: null,
    layout: { weeks: [{ sessions: [{ blocks: [] }, { blocks: [] }] }] },
  });
});
afterEach(() => void vi.useRealTimers());

it("saves a change made just before the screen is left", async () => {
  const tab = await openTab();
  await tab.name(0, "Squat day");
  await tab.leave();
  await wait(SAVE_AFTER_MS);
  expect(names()).toEqual(["Squat day", undefined]);
});

it("keeps what each of two tabs changed", async () => {
  const [one, two] = [await openTab(), await openTab()];
  await one.name(0, "Squat day");
  await wait(SAVE_AFTER_MS);
  await two.name(1, "Bench day");
  await wait(SAVE_AFTER_MS);
  expect(names()).toEqual(["Squat day", "Bench day"]);
});

it("sends a change made with no signal once the connection is back", async () => {
  const tab = await openTab();
  reachable = false;
  await tab.name(0, "Squat day");
  await wait(SAVE_AFTER_MS);
  expect(tab.copy().state).toBe("refused");
  reachable = true;
  window.dispatchEvent(new Event("online"));
  await wait(1);
  expect(names()).toEqual(["Squat day", undefined]);
  expect(tab.copy().state).toBe("saved");
});
