// One drawing in the grid: the frame at its true width, scaled to the shell's zoom, with what it
// measured beside its label and the comments pinned to it. In comment mode, pointing at the
// drawing outlines what is under the pointer and a click pins a comment to it.
import { useEffect, useRef, useState } from "react";
import type { Target, Thread } from "./api.ts";

export interface Check {
  kind: "sideways" | "small-target" | "contrast" | "console";
  message: string;
  selectors: string[];
}

/**
 * Frames load a few at a time, and only once on screen: a part with many scenarios is a hundred
 * frames, each loading the app's modules, which no browser can do at once.
 */
const SLOTS = 4;
let running = 0;
const waiting: (() => void)[] = [];
function takeSlot(start: () => void): () => void {
  let done = false;
  let started = false;
  const go = () => {
    if (done) return;
    started = true;
    running++;
    start();
  };
  if (running < SLOTS) go();
  else waiting.push(go);
  return () => {
    if (done) return;
    done = true;
    if (!started) {
      const at = waiting.indexOf(go);
      if (at >= 0) waiting.splice(at, 1);
      return;
    }
    running--;
    waiting.shift()?.();
  };
}

export const frameKey = (part: string, scenario: string, look: string, width: number) =>
  `${part}|${scenario}|${look}|${width}`;

function selectorOf(element: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== node.ownerDocument.body && node.parentElement) {
    const parent: Element = node.parentElement;
    const tag = node.tagName.toLowerCase();
    const same = [...parent.children].filter((c) => c.tagName === node?.tagName);
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return `body > ${parts.join(" > ")}`;
}

function targetOf(element: Element): Target {
  const rect = element.getBoundingClientRect();
  const win = element.ownerDocument.defaultView;
  const label =
    element.getAttribute("aria-label") ??
    element.getAttribute("placeholder") ??
    (element.textContent ?? "").replace(/\s+/g, " ").trim();
  return {
    selector: selectorOf(element),
    tag: element.tagName.toLowerCase(),
    text: label.slice(0, 80),
    rect: {
      x: Math.round(rect.left + (win?.scrollX ?? 0)),
      y: Math.round(rect.top + (win?.scrollY ?? 0)),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
  };
}

const OUTLINE_ID = "workbench-outline";

function outline(doc: Document, rects: DOMRect[], colour: string, id = OUTLINE_ID) {
  for (const n of doc.querySelectorAll(`[data-workbench="${id}"]`)) n.remove();
  for (const rect of rects) {
    const box = doc.createElement("div");
    box.dataset.workbench = id;
    Object.assign(box.style, {
      position: "absolute",
      left: `${rect.left + (doc.defaultView?.scrollX ?? 0) - 2}px`,
      top: `${rect.top + (doc.defaultView?.scrollY ?? 0) - 2}px`,
      width: `${rect.width + 4}px`,
      height: `${rect.height + 4}px`,
      outline: `2px solid ${colour}`,
      borderRadius: "3px",
      pointerEvents: "none",
      zIndex: "2147483647",
      background: `${colour}18`,
    });
    doc.body.appendChild(box);
  }
}

export function FrameCard(props: {
  part: string;
  scenario: string;
  look: string;
  width: number;
  zoom: number;
  commentMode: boolean;
  threads: Thread[];
  focused: string | null;
  reloadToken: number;
  onPick: (target: Target) => void;
  onFocusThread: (id: string) => void;
}) {
  const { part, scenario, look, width, zoom, commentMode, threads, focused } = props;
  const key = frameKey(part, scenario, look, width);
  const iframe = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setOnScreen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a redraw takes a slot again.
  useEffect(() => {
    if (!onScreen) return;
    setAllowed(false);
    release.current = takeSlot(() => setAllowed(true));
    // A frame that never says it is ready gives its slot up after a while.
    const timer = window.setTimeout(() => release.current?.(), 20000);
    return () => {
      window.clearTimeout(timer);
      release.current?.();
    };
  }, [onScreen, props.reloadToken]);
  const [height, setHeight] = useState(120);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const modeRef = useRef(commentMode);
  modeRef.current = commentMode;
  const pickRef = useRef(props.onPick);
  pickRef.current = props.onPick;

  // Size and checks, from the frame.
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        frame?: string;
        type?: string;
        height?: number;
        checks?: Check[];
      };
      if (data?.source !== "workbench-frame" || data.frame !== key) return;
      if (data.type === "size" && data.height) setHeight(Math.min(data.height, 4000));
      if (data.type === "checks") {
        setChecks(data.checks ?? []);
        release.current?.();
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [key]);

  // Comment mode: outline under the pointer, pin on click.
  const attach = () => {
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const target = (event: Event) => {
      const el = event.target as Element | null;
      return el && el.nodeType === 1 && el !== doc.body && el !== doc.documentElement ? el : null;
    };
    doc.addEventListener("mousemove", (event) => {
      if (!modeRef.current) return;
      const el = target(event);
      outline(doc, el ? [el.getBoundingClientRect()] : [], "#d946ef");
    });
    doc.addEventListener("mouseleave", () => outline(doc, [], "#d946ef"));
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"])
      doc.addEventListener(
        type,
        (event) => {
          if (!modeRef.current) return;
          event.preventDefault();
          event.stopPropagation();
        },
        true,
      );
    doc.addEventListener(
      "click",
      (event) => {
        if (!modeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        const el = target(event);
        if (el) pickRef.current(targetOf(el));
      },
      true,
    );
  };

  useEffect(() => {
    if (!commentMode) {
      const doc = iframe.current?.contentDocument;
      if (doc) outline(doc, [], "#d946ef");
    }
  }, [commentMode]);

  // A focused comment: outline its element.
  const pinned = threads.filter(
    (t) => t.scenario === scenario && t.look === look && t.width === width && t.target,
  );
  const pinnedKey = pinned.map((t) => `${t.id}:${t.state}`).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: redrawn when the pins or the focus change.
  useEffect(() => {
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const thread = pinned.find((t) => t.id === focused);
    if (!thread?.target) return outline(doc, [], "#f59e0b", "focus");
    const el = doc.querySelector(thread.target.selector);
    const rect = el?.getBoundingClientRect();
    outline(
      doc,
      [
        rect ??
          new DOMRect(
            thread.target.rect.x,
            thread.target.rect.y,
            thread.target.rect.width,
            thread.target.rect.height,
          ),
      ],
      "#f59e0b",
      "focus",
    );
    iframe.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focused, pinnedKey]);

  // Outline what a check found.
  useEffect(() => {
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const check = checks?.find((c) => c.kind === shown);
    const rects = (check?.selectors ?? [])
      .map((s) => doc.querySelector(s)?.getBoundingClientRect())
      .filter((r): r is DOMRect => Boolean(r));
    outline(doc, rects, "#ef4444", "check");
  }, [shown, checks]);

  const src = `/frame.html?part=${encodeURIComponent(part)}&scenario=${encodeURIComponent(scenario)}&look=${look}&frame=${encodeURIComponent(key)}&r=${props.reloadToken}`;

  return (
    <div className="wb-frame">
      <div className="wb-frame-label">
        <span>{width}px</span>
        {checks === null ? (
          <span className="wb-chip wb-chip-muted">drawing…</span>
        ) : checks.length === 0 ? (
          <span
            className="wb-chip wb-chip-ok"
            title="No sideways scroll, tap targets ≥44px, no console errors"
          >
            ✓
          </span>
        ) : (
          checks.map((check) => (
            <button
              type="button"
              key={check.kind}
              className={`wb-chip wb-chip-warn${shown === check.kind ? " wb-chip-on" : ""}`}
              title={check.message}
              onClick={() => setShown(shown === check.kind ? null : check.kind)}
            >
              {check.kind === "sideways"
                ? "↔ sideways"
                : check.kind === "small-target"
                  ? `◻ ${check.selectors.length} small`
                  : check.kind === "contrast"
                    ? `◐ ${check.selectors.length} faint`
                    : "⚠ console"}
            </button>
          ))
        )}
        <a
          className="wb-open"
          href={src}
          target="_blank"
          rel="noreferrer"
          title="Open this frame on its own"
        >
          ↗
        </a>
      </div>
      <div
        ref={box}
        className="wb-frame-box"
        style={{ width: width * zoom, height: height * zoom }}
      >
        <iframe
          ref={iframe}
          title={key}
          src={allowed ? src : "about:blank"}
          onLoad={attach}
          style={{ width, height, transform: `scale(${zoom})` }}
        />
        {pinned.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`wb-pin wb-pin-${t.state}${t.id === focused ? " wb-pin-focused" : ""}`}
            style={{
              left: ((t.target?.rect.x ?? 0) + (t.target?.rect.width ?? 0)) * zoom - 9,
              top: (t.target?.rect.y ?? 0) * zoom - 9,
            }}
            onClick={() => props.onFocusThread(t.id)}
            title={t.messages[0]?.text}
          >
            {t.id.split("#")[1]}
          </button>
        ))}
      </div>
    </div>
  );
}
