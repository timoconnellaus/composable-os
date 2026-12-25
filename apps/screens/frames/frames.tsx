// The mock-ups' page: draws one screen in one of its states, for design/tools/mockups.mjs to write
// out.
//
// The tool calls `window.__renderFrame(spec)`, which mounts the screen's view (a block's, or a
// waiting screen in apps/screens/waiting/) with one of its fixture's states as its
// props, in #frame at the page's size, and resolves once it has drawn (or with the error it threw).
import { Toaster, toast } from "@composable-os/ui/components/sonner";
import { Component, type ComponentType, createElement, Fragment, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../parts/shell/chrome";
import { wearWords } from "../src/words.ts";
import "./frames.css";

type Loader = () => Promise<unknown>;

const modules: Record<string, Loader> = {
  // The base layer's own screens (the calendar).
  ...import.meta.glob(["../../../blocks/native-*/*.tsx", "../../../blocks/web-*/*.tsx"]),
  ...import.meta.glob("../../../packs/*/blocks/**/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/**/*.tsx"),
  ...import.meta.glob("../waiting/**/*.tsx"),
  ...import.meta.glob("../waiting/**/*.ts"),
  ...import.meta.glob("../previews/frames/*.ts"),
  // A fixture for a screen with a place drawn by hand (a day by the clock) holds that drawing.
  ...import.meta.glob("../previews/frames/*.tsx"),
};

/** A glob's key (relative to apps/screens/src) as a path from the repository's root. */
function fromRoot(key: string): string {
  const parts = ["apps", "screens", "src"];
  for (const segment of key.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== ".") parts.push(segment);
  }
  return parts.join("/");
}

const byPath = new Map(Object.entries(modules).map(([key, load]) => [fromRoot(key), load]));

export interface FrameSpec {
  /** The screen's view: path#Export. */
  view: string;
  /** Its fixture module and the state drawn: path#state. */
  fixture: string;
  /** The page's size in the design; with `page`, the frame's (the window it is drawn in). */
  width: number;
  height: number;
  /** A frame pictured whole (a sheet over its shell): where the page sits in it, and its size. */
  page?: { x: number; y: number; width: number; height: number };
  /** With `page`: the design's picture of the frame's shell (the app's chrome), laid under it. */
  shell?: string;
  native: boolean;
  /** The page's --page-max, as its page in the app sets it (design/mockups.json). */
  pageMax?: string;
  theme: "light" | "dark";
  /** The Brand mode the frame is drawn in (design/tokens/tokens.css); "Composable OS" is the default. */
  brand: string;
  /**
   * The toast the frame shows over its page, raised here as the action raises it in the app
   * (the mockups give it, design/tools/mockups.mjs).
   */
  toast?: { success: boolean; title: string; description?: string; action?: string };
  /**
   * The staff shell drawn around the page (design/mockups.json gives it, with the screen's size
   * as `width` and `height`).
   */
  chrome?: Chrome;
}

class Boundary extends Component<
  { children?: ReactNode; onError: (e: string) => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(String(error instanceof Error ? error.message : error));
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

let root = createRoot(document.getElementById("root") as HTMLElement);

/** Clears the page between frames: the last screen, and what it left in the body (a portal). */
function clearPage() {
  toast.dismiss();
  root.unmount();
  for (const el of [...document.body.children]) {
    if (el.id !== "root" && el.tagName !== "SCRIPT") el.remove();
  }
  for (const el of [document.body, document.documentElement]) {
    el.removeAttribute("style");
    el.removeAttribute("data-scroll-locked");
    el.removeAttribute("aria-hidden");
  }
  root = createRoot(document.getElementById("root") as HTMLElement);
}

async function load(path: string): Promise<Record<string, unknown>> {
  const loader = byPath.get(path);
  if (!loader) throw new Error(`the page cannot load ${path}`);
  return (await loader()) as Record<string, unknown>;
}

async function renderFrame(spec: FrameSpec): Promise<{ ok: boolean; error?: string }> {
  clearPage();
  const html = document.documentElement;
  html.classList.toggle("dark", spec.theme === "dark");
  if (spec.theme === "dark") html.dataset.theme = "Dark";
  else delete html.dataset.theme;
  if (spec.brand && spec.brand !== "Composable OS") html.dataset.brand = spec.brand;
  else delete html.dataset.brand;
  wearWords(spec.brand !== "Tradies");
  const errors: string[] = [];
  const onError = (e: string) => errors.push(e);
  window.addEventListener("error", (e) => onError(String(e.message)), { once: true });
  const [viewPath, name] = spec.view.split("#");
  const [fixturePath, state] = spec.fixture.split("#");
  let element: ReactNode;
  try {
    const View = (await load(viewPath ?? ""))[name ?? ""] as ComponentType | undefined;
    if (!View) return { ok: false, error: `${viewPath} exports no ${name}` };
    const fixture = (await load(fixturePath ?? "")).fixture as
      | Record<string, Record<string, unknown>>
      | undefined;
    const props = fixture?.[state ?? "main"];
    if (!props) return { ok: false, error: `${fixturePath} has no state ${state}` };
    element = createElement(View, props);
  } catch (error) {
    return { ok: false, error: String(error) };
  }
  // The page as the app's frame gives it: its width, and the height the design's page has, what
  // runs past it cut off as the frame cuts it. A native screen sits in a column, as a phone's does.
  const style: Record<string, string | number> = {
    width: spec.width,
    height: spec.height,
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    background: "var(--background)",
  };
  if (spec.pageMax) style["--page-max"] = spec.pageMax;
  // A frame pictured whole: the window is the frame, the page sits at its offset in it, and what
  // the screen opens over it (a sheet, in a portal) covers the window as it covers the frame.
  const content = createElement(Boundary, { onError }, element);
  const inner = spec.chrome
    ? createElement(ChromeShell, { chrome: spec.chrome }, content)
    : spec.page
      ? createElement(
          "div",
          {
            style: {
              position: "absolute",
              left: spec.page.x,
              top: spec.page.y,
              width: spec.page.width,
              height: spec.page.height,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            },
          },
          content,
        )
      : content;
  if (spec.page) style.position = "relative";
  if (spec.page && spec.shell)
    style.background = `url(${spec.shell}) 0 0 / ${spec.width}px ${spec.height}px no-repeat, var(--background)`;
  const frame = createElement(
    "div",
    { id: "frame", "data-skin": spec.native ? "native" : "web", style, key: Math.random() },
    inner,
  );
  await new Promise<void>((resolve) => {
    root.render(
      spec.toast
        ? // The app's own toaster (apps/app/src/routes/__root.tsx), over the page.
          createElement(
            Fragment,
            null,
            frame,
            createElement(Toaster, {
              theme: spec.theme,
              position: "bottom-right",
              closeButton: true,
            }),
          )
        : frame,
    );
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  if (spec.toast) {
    const { success, title, description, action } = spec.toast;
    (success ? toast.success : toast.message)(title, {
      duration: Number.POSITIVE_INFINITY,
      ...(description ? { description } : {}),
      ...(action ? { action: { label: action, onClick: () => {} } } : {}),
    });
    // Drawn once it has come in and settled.
    await new Promise<void>((resolve) => setTimeout(resolve, 700));
  }
  await document.fonts.ready;
  if (errors.length) return { ok: false, error: errors.join("; ") };
  return { ok: true };
}

declare global {
  interface Window {
    __renderFrame: typeof renderFrame;
  }
}
window.__renderFrame = renderFrame;
document.body.dataset.ready = "1";
