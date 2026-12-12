// The parts checks' page (stage 95, ADR 1210): draws one code part with the props a design variant
// maps to, for design/tools/parts-styles.mjs and parts-pictures.mjs to measure and photograph.
//
// The checks call `window.__renderPart(spec)`, which mounts the part in #frame and resolves once
// it has drawn (or with the error it threw). A part's own preview, `parts/<Part name>.tsx`, is
// used when there is one: it takes the variant's values and returns what to draw.
import { Component, type ComponentType, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./parts.css";

// What a glob holds: a function that loads the module (Vite types its value as unknown).
type Loader = () => Promise<unknown>;

const modules: Record<string, Loader> = {
  ...import.meta.glob("../../../packages/ui/src/components/*.tsx"),
  ...import.meta.glob("../../../blocks/native-base/*.tsx"),
  // The app's own parts the library links to, until they move to packages/ui (stage 95).
  ...import.meta.glob("../../../apps/app/src/components/layout/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/record/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/data-table/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/today/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/views/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/places/*.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/app-sidebar.tsx"),
  ...import.meta.glob("../../../apps/app/src/components/empty-state.tsx"),
  ...import.meta.glob("../../../packs/*/blocks/**/*.tsx"),
};
const previews = import.meta.glob<{
  default: ComponentType<{ values: Record<string, string>; texts: Record<string, string> }>;
}>("../parts/*.tsx");

/** A glob's key (relative to apps/screens/src, as Vite shortens it) as a path from the repository's root. */
function fromRoot(key: string): string {
  const parts = ["apps", "screens", "src"];
  for (const segment of key.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== ".") parts.push(segment);
  }
  return parts.join("/");
}

const byPath = new Map(Object.entries(modules).map(([key, load]) => [fromRoot(key), load]));

/** A module by its path from the repository's root. */
function loaderFor(path: string): Loader | undefined {
  return byPath.get(path);
}

export interface PartSpec {
  /** path#Export */
  ref: string;
  /** The library part's name, for its own preview. */
  name: string;
  props: Record<string, unknown>;
  children?: string;
  /** The variant's values, for a preview. */
  values: Record<string, string>;
  /** The variant's words by the text property that holds them, for a preview. */
  texts?: Record<string, string>;
  /** The frame's width in pixels. */
  width: number;
  /** The frame's height, when the variant's is fixed. */
  height?: number;
  native: boolean;
  /** Drawn alone: not put inside the export its name starts with. */
  alone?: boolean;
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

/**
 * What a part sits in when it cannot draw alone: the export its name starts with (Dialog for
 * DialogContent), opened, with that export's Content or List between when there is one.
 */
function wrappers(name: string, mod: Record<string, unknown>) {
  const names = Object.keys(mod).filter((k) => /^[A-Z]/.test(k) && typeof mod[k] !== "string");
  const root = names
    .filter((k) => k !== name && name.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  if (!root) return [];
  const chain: { type: unknown; props: Record<string, unknown> }[] = [];
  // A provider for the family (SidebarProvider for SidebarMenuButton) goes outside everything.
  const provider = names.find(
    (k) => k.endsWith("Provider") && name.startsWith(k.slice(0, -"Provider".length)),
  );
  if (provider) chain.push({ type: mod[provider], props: {} });
  chain.push({
    type: mod[root],
    props: { open: true, defaultOpen: true, type: "single", defaultValue: "a", value: undefined },
  });
  for (const middle of ["Content", "List"]) {
    const between = `${root}${middle}`;
    if (between !== name && names.includes(between) && !name.endsWith("Trigger")) {
      chain.push({ type: mod[between], props: {} });
      break;
    }
  }
  return chain;
}

let root = createRoot(document.getElementById("root") as HTMLElement);

/**
 * Clears the page between parts: the last part unmounted, and whatever it left in the body (a
 * dialog's portal and overlay, a native sheet's modal, a locked scroll) taken away.
 */
function clearPage() {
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

async function renderPart(
  spec: PartSpec,
): Promise<{ ok: boolean; error?: string; wrapped?: number }> {
  clearPage();
  const [path, name] = spec.ref.split("#");
  const errors: string[] = [];
  const onError = (e: string) => errors.push(e);
  window.addEventListener("error", (e) => onError(String(e.message)), { once: true });
  let element: ReactNode;
  let wrapped = 0;
  const preview = previews[`../parts/${spec.name.replaceAll(" / ", "-").replaceAll(" ", "-")}.tsx`];
  if (preview) {
    const P = (await preview()).default;
    element = createElement(P, { values: spec.values, texts: spec.texts ?? {} });
  } else {
    const load = path ? loaderFor(path) : undefined;
    if (!load) return { ok: false, error: `the page cannot load ${path}` };
    let mod: Record<string, unknown>;
    try {
      mod = (await load()) as Record<string, unknown>;
    } catch (error) {
      return { ok: false, error: `${path} did not load: ${String(error)}` };
    }
    const Part = mod[name ?? ""];
    if (!Part) return { ok: false, error: `${path} exports no ${name}` };
    element = createElement(Part as ComponentType, spec.props, spec.children);
    if (!spec.native && !spec.alone) {
      const chain = wrappers(name ?? "", mod);
      wrapped = chain.length;
      for (const w of [...chain].reverse())
        element = createElement(w.type as ComponentType, w.props, element);
    }
  }
  // A native part sits in a column, as a React Native view does, and stretches across it.
  const style: Record<string, string | number> = spec.native
    ? { width: spec.width, display: "flex", flexDirection: "column" }
    : { width: spec.width, display: "flow-root" };
  if (spec.height) style.minHeight = spec.height;
  await new Promise<void>((resolve) => {
    root.render(
      createElement(
        "div",
        { id: "frame", "data-skin": spec.native ? "native" : "web", style, key: Math.random() },
        createElement(Boundary, { onError }, element),
      ),
    );
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  await document.fonts.ready;
  if (errors.length) return { ok: false, error: errors.join("; ") };
  return { ok: true, wrapped };
}

/** A CSS colour as sRGB hex (#rrggbb, or #rrggbbaa when see-through), as the design writes it. */
function hex(color: string): string | null {
  if (!color || color === "transparent") return null;
  // An rgb() colour is read as it is written: a canvas rounds a see-through one's channels.
  const rgb = color.match(/^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:,? \/? ?([\d.]+%?))?\)$/);
  if (rgb) {
    const [r, g, b] = [rgb[1], rgb[2], rgb[3]].map((x) => Math.round(Number(x)));
    const alpha =
      rgb[4] === undefined
        ? 1
        : rgb[4].endsWith("%")
          ? Number.parseFloat(rgb[4]) / 100
          : Number(rgb[4]);
    if (!alpha) return null;
    const to = (x: number) => x.toString(16).padStart(2, "0");
    return `#${to(r ?? 0)}${to(g ?? 0)}${to(b ?? 0)}${alpha < 1 ? to(Math.round(alpha * 255)) : ""}`;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" });
  if (!ctx) return null;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data as unknown as number[];
  if (!a) return null;
  const to = (x: number) => x.toString(16).padStart(2, "0");
  return `#${to(r ?? 0)}${to(g ?? 0)}${to(b ?? 0)}${(a ?? 255) < 255 ? to(a ?? 255) : ""}`;
}

/** Loads modules ahead of a run, so Vite has bundled what they need before anything is measured. */
async function warm(paths: string[]): Promise<string[]> {
  const failed: string[] = [];
  for (const path of paths) {
    const load = loaderFor(path);
    if (!load) continue;
    try {
      await load();
    } catch (error) {
      failed.push(`${path}: ${String(error)}`);
    }
  }
  return failed;
}

Object.assign(window, {
  __renderPart: renderPart,
  __hex: hex,
  __warm: warm,
  __modules: Object.keys(modules),
});
document.body.dataset.ready = "1";
