// One drawing: `frame.html?part=<layer>/<file>&scenario=<name>&look=<look>` draws that scenario of
// that part in that look, at whatever width the shell gives the frame. It tells the shell its
// height and what it measured (checks.ts), and marks itself ready (`body[data-ready]`).
import { TooltipProvider } from "@composable-os/ui/components/tooltip";
import { QueryClient, QueryClientProvider, useIsFetching } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { Component, type ReactNode, StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { partById } from "../catalog.ts";
import { type ScenarioOptions, scenarioOptions } from "../define.ts";
import { forever, setAnswers } from "../fake/call-operation.ts";
import { measure } from "./checks.ts";
import { APP_CONTEXT } from "./context.ts";

const params = new URLSearchParams(window.location.search);
const partId = params.get("part") ?? "";
const scenarioName = params.get("scenario") ?? "";
const look = params.get("look") ?? "app-light";
const frameId = params.get("frame") ?? "";
const layer = partId.split("/")[0];

/** A fixed clock: every drawing is of Monday 2 March 2026, 09:30, so nothing changes on its own. */
const NOW = new Date("2026-03-02T09:30:00").getTime();
{
  const RealDate = Date;
  const offset = NOW - RealDate.now();
  class FixedDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset);
      // biome-ignore lint/suspicious/noExplicitAny: Date's constructor overloads, passed through.
      else super(...(args as [any]));
    }
    static override now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = FixedDate as DateConstructor;
}

function post(message: Record<string, unknown>) {
  window.parent?.postMessage({ source: "workbench-frame", frame: frameId, ...message }, "*");
}

class Boundary extends Component<{ children: ReactNode }, { failed: string | null }> {
  override state = { failed: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { failed: error instanceof Error ? (error.stack ?? error.message) : String(error) };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <pre
        data-workbench-crash
        style={{ color: "#b91c1c", whiteSpace: "pre-wrap", font: "12px ui-monospace", padding: 12 }}
      >
        The part threw while drawing:{"\n"}
        {this.state.failed}
      </pre>
    );
  }
}

/**
 * Ready once nothing has been fetching for a few frames (a load the scenario answers `pending()`
 * never finishes, so it is not waited for); then measure and report.
 */
function Settle() {
  const fetching = useIsFetching() > forever();
  useEffect(() => {
    if (fetching) return;
    let id = 0;
    const timer = window.setTimeout(() => {
      id = requestAnimationFrame(() => {
        document.body.dataset.ready = "1";
        post({ type: "checks", checks: measure() });
      });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(id);
    };
  }, [fetching]);
  return null;
}

function reportSize(native: boolean, scenario: ScenarioOptions) {
  const send = () => {
    const content = document.getElementById("root")?.getBoundingClientRect().height ?? 0;
    const height = Math.max(
      scenario.height ?? 0,
      native ? (scenario.height ?? 640) : 0,
      Math.ceil(content),
      document.documentElement.scrollHeight > window.innerHeight
        ? document.documentElement.scrollHeight
        : 0,
      60,
    );
    post({ type: "size", height });
  };
  const observer = new ResizeObserver(send);
  const root = document.getElementById("root");
  if (root) observer.observe(root);
  send();
}

async function loadLook() {
  if (layer === "native") await import("../looks/native.css");
  else if (look === "client") await import("../looks/client.css");
  else await import("../looks/app.css");
  if (look === "app-dark") document.documentElement.classList.add("dark");
}

function Drawing({ scenario, native }: { scenario: ScenarioOptions; native: boolean }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: Number.POSITIVE_INFINITY,
            refetchOnWindowFocus: false,
          },
          mutations: { retry: false },
        },
      }),
  );
  const [router] = useState(() => {
    const root = createRootRoute();
    const app = createRoute({
      getParentRoute: () => root,
      id: "_app",
      beforeLoad: () => APP_CONTEXT,
    });
    const page = createRoute({
      getParentRoute: () => app,
      path: "$",
      component: () => (
        <Boundary>
          {native ? (
            <div
              style={{
                height: scenario.height ?? 640,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              {scenario.render()}
            </div>
          ) : (
            scenario.render()
          )}
        </Boundary>
      ),
    });
    return createRouter({
      routeTree: root.addChildren([app.addChildren([page])]),
      history: createMemoryHistory({ initialEntries: [scenario.path ?? "/"] }),
      context: { queryClient },
      defaultPendingMinMs: 0,
    });
  });
  return (
    <QueryClientProvider client={queryClient}>
      {/* The app's root gives every page a tooltip provider (apps/app/src/routes/__root.tsx). */}
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
      <Settle />
    </QueryClientProvider>
  );
}

async function start() {
  const root = document.getElementById("root");
  if (!root) return;
  const entry = partById.get(partId);
  if (!entry) {
    root.textContent = `No scenarios for ${partId} (apps/workbench/scenarios/${partId}.tsx)`;
    return;
  }
  if (params.has("list")) {
    // The command's `verify` asks for the scenarios' names.
    const part = await entry.load();
    document.body.dataset.scenarios = JSON.stringify(Object.keys(part.scenarios));
    document.body.dataset.ready = "1";
    return;
  }
  await loadLook();
  const part = await entry.load();
  const raw = part.scenarios[scenarioName];
  if (!raw) {
    root.textContent = `${part.name} has no scenario "${scenarioName}"`;
    return;
  }
  const scenario = scenarioOptions(raw);
  setAnswers((scenario.answers ?? {}) as Record<string, unknown>);
  const native = layer === "native";
  mountOnce(root).render(
    <StrictMode>
      <Drawing scenario={scenario} native={native} />
    </StrictMode>,
  );
  reportSize(native, scenario);
}

start().catch((error: unknown) => {
  const root = document.getElementById("root");
  if (root) root.textContent = `The frame did not load: ${String(error)}`;
  console.error(error);
});

/** One React root per page, however often Vite runs this entry. */
function mountOnce(element: HTMLElement) {
  const w = window as { __workbenchRoot?: ReturnType<typeof createRoot> };
  w.__workbenchRoot ??= createRoot(element);
  return w.__workbenchRoot;
}

// A scenario or part changed: Vite runs this entry again. Draw afresh rather than mount twice.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
