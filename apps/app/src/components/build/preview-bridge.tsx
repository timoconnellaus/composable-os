// The preview frame's side of Build (stage 87 step 2, ADR 1091): inside the business's app on its
// preview hostname, framed by Build, it takes two messages, and only from the page that framed it
// (its parent window, at the origin it was opened from):
// - `outline`: the ids of what the draft made, outlined wherever the page links to or shows them;
// - `ticket`: a renewed preview ticket's address, fetched here so the frame signs itself in again
//   without leaving its page.
// Anywhere else (the app not framed, or framed by another origin) it does nothing.
import { useEffect, useState } from "react";
import { PREVIEW_MESSAGE } from "./build-preview.tsx";

const ID = /^[a-z]{2,4}_[0-9A-HJKMNP-TV-Z]{26}$/;
const ENTER = "/__preview/enter";

/** The origin of the page that framed this one, or null when it is not framed. */
function framer(): string | null {
  if (typeof window === "undefined" || window.parent === window || !document.referrer) return null;
  try {
    return new URL(document.referrer).origin;
  } catch {
    return null;
  }
}

export function PreviewBridge() {
  const [outlined, setOutlined] = useState<string[]>([]);
  useEffect(() => {
    const parent = framer();
    if (!parent || parent === window.location.origin) return;
    const listen = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== parent) return;
      const data = event.data as { type?: unknown; outline?: unknown; ticket?: unknown } | null;
      if (data?.type !== PREVIEW_MESSAGE) return;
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
    return () => window.removeEventListener("message", listen);
  }, []);
  if (!outlined.length) return null;
  const selectors = outlined.flatMap((id) => [`a[href*="${id}"]`, `[data-record-id="${id}"]`]);
  return (
    <style data-testid="preview-outlines">{`${selectors.join(",")}{outline:2px dashed var(--primary);outline-offset:2px;border-radius:4px}`}</style>
  );
}
