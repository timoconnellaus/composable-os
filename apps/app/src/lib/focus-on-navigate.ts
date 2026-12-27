import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

/**
 * After a page change, moves focus to the new page's title when focus would otherwise be lost
 * (the clicked link unmounted, or nothing had focus), so keyboard and screen-reader users land
 * on the page they opened. Focus that is still somewhere sensible (a dialog, the palette) stays.
 */
export function useFocusOnNavigate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const frame = requestAnimationFrame(() => {
      const current = document.activeElement;
      if (current && current !== document.body && current.isConnected) return;
      document.querySelector<HTMLElement>("[data-page-title]")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}
