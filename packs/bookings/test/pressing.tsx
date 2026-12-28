// A block drawn and pressed as a person does, for the pack's DOM tests: a press is found by the
// words on it, on the web and on the phone alike.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";

const PRESSED = "rn-pressable, button, [role=switch], [role=radio], [role=option], label";

/** The host's refusal until a parent or guardian signs for this child, as the typed client throws it. */
export const signsFirst = (name: string) =>
  Object.assign(new Error(`A parent or guardian signs for ${name} first.`), {
    code: "invalid_input",
    details: {
      rule: "guardian_signs",
      personId: `per_${name.toLowerCase()}`,
      self: false,
      name,
      state: "needed",
    },
  });

/** One page for each test, at the made-up gym's own time. */
export function page(now: Date) {
  let el: HTMLElement;
  let root: Root;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now });
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
  });
  afterEach(() => {
    act(() => root.unmount());
    inputs.clear();
    el.remove();
    vi.useRealTimers();
  });
  const settle = () =>
    act(async () => {
      for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
    });
  /** What says the words: the last such, as a sheet or a dialog sits over the page. */
  const find = (words: string) =>
    [...document.querySelectorAll<HTMLElement>(PRESSED)]
      .filter((node) =>
        [node.textContent, node.getAttribute("aria-label"), node.dataset.label]
          .join(" ")
          .includes(words),
      )
      .at(-1);
  return {
    async draw(node: ReactNode) {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await act(async () =>
        root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>),
      );
      await settle();
    },
    find,
    async press(words: string) {
      const target = find(words);
      if (!target) {
        throw new Error(`nothing to press says "${words}": ${document.body.textContent}`);
      }
      await act(async () => target.click());
      await settle();
    },
    async type(label: string, value: string) {
      // The phone's box, named with its need as a screen reader says it.
      const native = inputs.get(`${label}, required`) ?? inputs.get(label);
      if (native) {
        await act(async () => native(value));
        return settle();
      }
      const labelled = [...document.querySelectorAll("label")].find((l) =>
        l.textContent?.includes(label),
      );
      const input =
        document.querySelector<HTMLInputElement>(`[aria-label="${label}"]`) ??
        (labelled?.htmlFor
          ? (document.getElementById(labelled.htmlFor) as HTMLInputElement | null)
          : null);
      if (!input) throw new Error(`no box is called "${label}"`);
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await settle();
    },
  };
}

export const says = (words: string) => expect(document.body.textContent).toContain(words);
export const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);
