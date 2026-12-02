// "Scrolled to the guest" (stage 86 Part E): a search hit for a log or a `partOf` record opens its
// parent's page at the tab listing it with `?focus=<id>`. The page scrolls that record's row into
// view, once it has drawn, and marks it briefly (`data-focused`, a quiet background in
// styles.css); with reduced motion it jumps there and the mark does not fade. A row is any
// element carrying the record's id (`data-record-id`: a record tab's table row, a card).
import { useEffect } from "react";

/** How long the row stays marked. */
export const FOCUS_MARK_MS = 2_500;
/** How long the page waits for the row to draw (its tab's records are read after the page). */
const WAIT_MS = 10_000;

/** The `focus` search parameter, when it names a record id. */
export function focusParam(value: unknown): string | undefined {
  return typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : undefined;
}

/** The selector of a record's row on the page. */
export function rowSelector(id: string): string {
  return `[data-record-id="${id.replaceAll('"', "")}"]`;
}

/** Scrolls the row of record `id` into view once it is drawn, and marks it for a moment. */
export function useFocusRecord(id: string | undefined, ready = true): void {
  useEffect(() => {
    if (!id || !ready || typeof document === "undefined") return;
    let unmark: ReturnType<typeof setTimeout> | undefined;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const focus = (row: Element) => {
      row.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
      row.setAttribute("data-focused", "true");
      unmark = setTimeout(() => row.removeAttribute("data-focused"), FOCUS_MARK_MS);
    };
    const found = document.querySelector(rowSelector(id));
    if (found) {
      focus(found);
      return () => clearTimeout(unmark);
    }
    const observer = new MutationObserver(() => {
      const row = document.querySelector(rowSelector(id));
      if (!row) return;
      observer.disconnect();
      focus(row);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const stop = setTimeout(() => observer.disconnect(), WAIT_MS);
    return () => {
      observer.disconnect();
      clearTimeout(stop);
      clearTimeout(unmark);
    };
  }, [id, ready]);
}
