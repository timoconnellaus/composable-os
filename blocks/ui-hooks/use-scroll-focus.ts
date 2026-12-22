import { useEffect, useState } from "react";

/**
 * A scroller a keyboard can reach (U23, WCAG 2.1.1): while its content runs past it, it takes
 * focus, so the arrow keys scroll it; while everything fits it is no stop on the way through the
 * page. Spread what this returns on the element that scrolls.
 */
export function useScrollFocus<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    if (!node || typeof ResizeObserver === "undefined") return;
    const measure = () =>
      setOverflows(
        node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1,
      );
    measure();
    // The scroller's own size and its content's: either changes whether the content fits.
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    return () => observer.disconnect();
  }, [node]);
  return { ref: setNode, tabIndex: overflows ? 0 : undefined } as const;
}
