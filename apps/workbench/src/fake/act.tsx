// What a person does before a scenario is looked at: click Edit, type a word, pick a file. A
// state that only a person's steps reach (a form in its Edit mode, a save that failed, a menu
// open) is drawn by doing those steps once the part has drawn. And the toasts a part raises (a
// save's failure is often only a toast), held on screen so they can be seen.
import { Toaster } from "@composable-os/ui/components/sonner";
import { type ReactNode, useEffect } from "react";

export type Step =
  /** Press the first element matching `click` (whose text includes `text`, when given). */
  | { click: string; text?: string }
  /** Type `value` into the input or text area matching `type`. */
  | { type: string; value: string }
  /** Choose a file in the file input matching `file`. */
  | { file: string; name?: string; mime?: string }
  /** Wait this many milliseconds. */
  | { wait: number };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The element, once it is drawn (up to two seconds). */
async function find(selector: string, text?: string): Promise<HTMLElement | null> {
  for (let i = 0; i < 40; i++) {
    const all = [...document.querySelectorAll<HTMLElement>(selector)];
    const hit = text ? all.find((e) => e.textContent?.includes(text)) : all[0];
    if (hit) return hit;
    await sleep(50);
  }
  console.warn(`workbench: nothing matches ${selector}${text ? ` with "${text}"` : ""}`);
  return null;
}

/** A press as a pointer makes it: Radix menus open on pointer down, buttons on click. */
function press(element: HTMLElement) {
  const init = { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" } as const;
  element.dispatchEvent(new PointerEvent("pointerdown", init));
  element.dispatchEvent(new MouseEvent("mousedown", init));
  element.dispatchEvent(new PointerEvent("pointerup", init));
  element.dispatchEvent(new MouseEvent("mouseup", init));
  element.click();
}

/** Sets an input's value the way typing does, so React's onChange sees it. */
function typeInto(element: HTMLElement, value: string) {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  element.focus();
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function chooseFile(element: HTMLElement, name: string, mime: string) {
  if (!(element instanceof HTMLInputElement)) return;
  const transfer = new DataTransfer();
  transfer.items.add(new File([new Uint8Array(2048)], name, { type: mime }));
  element.files = transfer.files;
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Draws `children`, then does `steps` in order. */
export function Act({ steps, children }: { steps: Step[]; children: ReactNode }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the steps run once, on the first draw.
  useEffect(() => {
    let stopped = false;
    void (async () => {
      await sleep(80);
      for (const step of steps) {
        if (stopped) return;
        if ("wait" in step) {
          await sleep(step.wait);
          continue;
        }
        if ("click" in step) {
          const element = await find(step.click, step.text);
          if (element && !stopped) press(element);
        } else if ("type" in step) {
          const element = await find(step.type);
          if (element && !stopped) typeInto(element, step.value);
        } else {
          const element = await find(step.file);
          if (element && !stopped)
            chooseFile(element, step.name ?? "photo.jpg", step.mime ?? "image/jpeg");
        }
        await sleep(60);
      }
    })();
    return () => {
      stopped = true;
    };
  }, []);
  return <>{children}</>;
}

/** The app's toaster, its toasts kept until the frame is closed. */
export function Toasts() {
  const dark = document.documentElement.classList.contains("dark");
  return <Toaster theme={dark ? "dark" : "light"} duration={Number.POSITIVE_INFINITY} />;
}

/**
 * Answers the part's own `fetch` to a matching address (an upload, which goes around the
 * operations): a response, or `"never"` for a request that never finishes. Nothing reaches the
 * network, so a refusal draws without the browser logging a failed load.
 */
export function answerFetch(match: RegExp, answer: { status: number; body: unknown } | "never") {
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!match.test(url)) return real(input, init);
    if (answer === "never") return new Promise<Response>(() => {});
    return Promise.resolve(
      new Response(JSON.stringify(answer.body), {
        status: answer.status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}
