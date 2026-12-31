// How the Shop's screens are pressed through in a test: drawn over answers given by name, with
// everything they write kept. A phone's screen is drawn with the shared shims (blocks/test).
import { act, type ReactNode, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, vi } from "vitest";
import {
  createShopHooks,
  memoryStorage,
  SHOP_HOOKS_CALL,
  type ShopHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Call = (input: unknown) => Promise<unknown>;

function useQuery({
  call,
  input,
  enabled = true,
}: {
  call: Call;
  input: unknown;
  enabled?: boolean;
}) {
  const key = JSON.stringify(input);
  const [state, setState] = useState<{ key?: string; data?: unknown; error?: unknown }>({});
  const refetch = useCallback(async () => {
    try {
      setState({ key, data: await call(JSON.parse(key)) });
    } catch (error) {
      setState({ key, error });
    }
  }, [call, key]);
  useEffect(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);
  const here = state.key === key;
  return {
    data: here ? state.data : undefined,
    error: here ? (state.error ?? null) : null,
    isPending: enabled && !here,
    refetch,
  };
}
const useMutation = ({ call }: { call: Call }) => ({
  isPending: false,
  error: null,
  mutateAsync: call,
});

export type Asked = [name: string, input: Record<string, unknown>];
export type Answers = Record<string, unknown>;

/** The pack's hooks over the answers given, and everything written through them. */
export function shopOver(answers: Answers) {
  const wrote: Asked[] = [];
  const kept = memoryStorage();
  const names = [...new Set(Object.values(SHOP_HOOKS_CALL).flat())] as string[];
  const calls = Object.fromEntries(
    names.map((name): [string, Call] => [
      name,
      async (input) => {
        const answer = answers[name];
        if (name in answers === false) throw new Error(`${name} was not expected`);
        return typeof answer === "function"
          ? (answer as (input: unknown) => unknown)(input)
          : JSON.parse(JSON.stringify(answer));
      },
    ]),
  );
  const client = {
    operations: calls,
    query: (name: string, input: unknown) => ({ call: calls[name], input }),
    mutation: (name: string) => ({
      call: (input: unknown) => {
        wrote.push([name, input as Record<string, unknown>]);
        return calls[name]?.(input);
      },
    }),
  };
  const shop = createShopHooks(
    { useQuery, useMutation, useState, useEffect } as never,
    client as never,
    () => kept,
  ) as unknown as ShopHooks;
  return { shop, wrote };
}

let root: Root;
let page: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-03-02T09:30:00Z"), toFake: ["Date"] });
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.useRealTimers();
});

export const settle = () =>
  act(async () => void (await new Promise((done) => setTimeout(done, 5))));
export async function show(screen: ReactNode) {
  act(() => root.render(screen));
  await settle();
}
const named = (el: Element) =>
  el.getAttribute("aria-label") ?? el.getAttribute("data-label") ?? el.textContent?.trim() ?? "";
function button(name: string): HTMLElement {
  const all = [...document.body.querySelectorAll<HTMLElement>("button, rn-pressable")];
  const found = all.find((b) => named(b) === name) ?? all.find((b) => named(b).startsWith(name));
  if (!found) throw new Error(`No button "${name}" among ${all.map(named).join(" | ")}`);
  return found;
}
export async function press(name: string) {
  act(() => button(name).click());
  await settle();
}
export async function type(label: string, value: string) {
  const input = [...document.body.querySelectorAll<HTMLInputElement>("input, textarea")].find(
    (el) => named(el) === label || el.labels?.[0]?.textContent?.startsWith(label),
  );
  if (!input) throw new Error(`No field "${label}"`);
  act(() => {
    const proto = Object.getPrototypeOf(input);
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
export const words = () => document.body.textContent ?? "";
