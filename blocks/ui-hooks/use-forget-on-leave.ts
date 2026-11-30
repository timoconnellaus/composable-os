import { useEffect, useRef } from "react";

/**
 * Forgets what a person entered or was shown when they leave the page, and when the browser
 * brings the page back from its back-forward cache: a name typed, a signature, hours or pay are
 * never shown again to whoever presses Back on the device. `cameBack` runs after the forgetting
 * when the page is brought back, for a screen that reads again what it may show.
 */
export function useForgetOnLeave(forget: () => void, cameBack?: () => void): void {
  const latest = useRef({ forget, cameBack });
  latest.current = { forget, cameBack };
  useEffect(() => {
    const hide = () => latest.current.forget();
    const show = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      latest.current.forget();
      latest.current.cameBack?.();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    };
  }, []);
}
