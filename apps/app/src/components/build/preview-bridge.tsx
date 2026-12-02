// The preview frame's side of Build (stage 87 steps 2 and 6, ADR 1091): inside the business's app
// on its preview hostname, framed by Build, it takes three messages, and only from the page that
// framed it (its parent window, at the origin it was opened from):
// - `outline`: the ids of what the draft made, outlined wherever the page links to or shows them;
// - `ticket`: a renewed preview ticket's address, fetched here so the frame signs itself in again
//   without leaving its page;
// - `point`: pointing on or off (step 6). While it is on, every part the page marked with its names
//   (`pointAt`) is outlined, the one under the pointer more strongly, and a click does nothing in
//   the app: it sends the part's names to that page and only to it (`pointed`), and pointing ends.
//   Escape ends it too, and says so (`pointing: false`).
// When it starts it tells that page it is listening (`ready`), which sends the outlines and pointing
// again: a message sent while the page was still loading would otherwise be lost.
// Anywhere else (the app not framed, or framed by another origin) it does nothing.
import { useEffect, useState } from "react";
import { POINT_ATTRIBUTE, pointedAt } from "#/lib/point";
import { PREVIEW_MESSAGE } from "./build-preview.tsx";

/** The part under the pointer while pointing, outlined more strongly. */
const HOVER_ATTRIBUTE = "data-point-hover";

const ID = /^[a-z]{2,4}_[0-9A-HJKMNP-TV-Z]{26}$/;
const ENTER = "/__preview/enter";

/** The origin of the page that framed this one, or null when it is not framed. */
function framer(): string | null {
  if (typeof window === "undefined" || window.parent === window) return null;
  // The browser's own record of who framed this page (Chromium and WebKit), which a reload or a
  // navigation inside the frame keeps; else the page that opened it.
  const ancestor = window.location.ancestorOrigins?.[0];
  if (ancestor) return ancestor;
  if (!document.referrer) return null;
  try {
    return new URL(document.referrer).origin;
  } catch {
    return null;
  }
}

export function PreviewBridge() {
  const [outlined, setOutlined] = useState<string[]>([]);
  const [pointing, setPointing] = useState(false);
  useEffect(() => {
    const parent = framer();
    if (!parent || parent === window.location.origin) return;
    const listen = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== parent) return;
      const data = event.data as {
        type?: unknown;
        outline?: unknown;
        ticket?: unknown;
        point?: unknown;
      } | null;
      if (data?.type !== PREVIEW_MESSAGE) return;
      if (typeof data.point === "boolean") setPointing(data.point);
      if (Array.isArray(data.outline)) {
        setOutlined(
          data.outline.filter((id): id is string => typeof id === "string" && ID.test(id)),
        );
      }
      if (typeof data.ticket === "string") {
        try {
          const url = new URL(data.ticket);
          if (url.origin === window.location.origin && url.pathname === ENTER) {
            void fetch(url, { credentials: "include", redirect: "manual" });
          }
        } catch {}
      }
    };
    window.addEventListener("message", listen);
    window.parent.postMessage({ type: PREVIEW_MESSAGE, ready: true }, parent);
    return () => window.removeEventListener("message", listen);
  }, []);
  usePointing(pointing, setPointing);
  const selectors = outlined.flatMap((id) => [`a[href*="${id}"]`, `[data-record-id="${id}"]`]);
  return (
    <>
      {selectors.length ? (
        <style data-testid="preview-outlines">{`${selectors.join(",")}{outline:2px dashed var(--primary);outline-offset:2px;border-radius:4px}`}</style>
      ) : null}
      {pointing ? (
        <style data-testid="preview-pointing">{`[${POINT_ATTRIBUTE}]{outline:1px dashed color-mix(in oklab,var(--primary) 55%,transparent);outline-offset:-1px}[${HOVER_ATTRIBUTE}]{outline:2px solid var(--primary);outline-offset:-2px;background-color:color-mix(in oklab,var(--primary) 8%,transparent)}*{cursor:crosshair !important}`}</style>
      ) : null}
    </>
  );
}

/**
 * While pointing: the part under the pointer is marked, and the first click (or tap) anywhere is
 * taken before the app sees it and sent to the page that framed this one.
 */
function usePointing(pointing: boolean, setPointing: (on: boolean) => void) {
  useEffect(() => {
    const parent = framer();
    if (!pointing || !parent) return;
    let hovered: Element | null = null;
    const hover = (target: EventTarget | null) => {
      const next = target instanceof Element ? target.closest(`[${POINT_ATTRIBUTE}]`) : null;
      if (next === hovered) return;
      hovered?.removeAttribute(HOVER_ATTRIBUTE);
      next?.setAttribute(HOVER_ATTRIBUTE, "");
      hovered = next;
    };
    const send = (message: Record<string, unknown>) =>
      window.parent.postMessage({ type: PREVIEW_MESSAGE, ...message }, parent);
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const click = (event: MouseEvent) => {
      swallow(event);
      const pointed = event.target instanceof Element ? pointedAt(event.target) : null;
      if (pointed) send({ pointed });
      setPointing(false);
    };
    const over = (event: Event) => hover(event.target);
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      swallow(event);
      send({ pointing: false });
      setPointing(false);
    };
    // Captured on the window, before the app's own handlers: a pointed link does not open, a
    // pointed card does not drag, a pointed button does not press.
    const options = { capture: true } as const;
    window.addEventListener("click", click, options);
    window.addEventListener("pointerdown", swallow, options);
    window.addEventListener("mousedown", swallow, options);
    window.addEventListener("dragstart", swallow, options);
    window.addEventListener("pointerover", over, options);
    window.addEventListener("keydown", key, options);
    return () => {
      hover(null);
      window.removeEventListener("click", click, options);
      window.removeEventListener("pointerdown", swallow, options);
      window.removeEventListener("mousedown", swallow, options);
      window.removeEventListener("dragstart", swallow, options);
      window.removeEventListener("pointerover", over, options);
      window.removeEventListener("keydown", key, options);
    };
  }, [pointing, setPointing]);
}
