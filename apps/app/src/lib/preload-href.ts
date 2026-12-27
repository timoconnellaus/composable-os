// Getting the page behind a link ready before it is followed, for a link whose address is known
// only at run time (HrefLink). The router's own Link does this itself, after the same wait.
import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

/**
 * How long a link is hovered or focused before its page is fetched. Passing over a menu's rows
 * takes less than this for each, so it fetches none of them.
 */
export const PRELOAD_DELAY_MS = 100;

export function usePreloadHref(href: string | undefined) {
  const router = useRouter();
  const preload = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    const now = () => {
      cancel();
      // An address of the app only: never a mail or phone link, nor another site.
      if (!href?.startsWith("/") || href.startsWith("//")) return;
      // A page that cannot be fetched ahead opens as it would have.
      void router.preloadRoute({ to: href }).catch(() => undefined);
    };
    const soon = () => {
      cancel();
      timer = setTimeout(now, PRELOAD_DELAY_MS);
    };
    return { soon, now, cancel };
  }, [router, href]);
  useEffect(() => preload.cancel, [preload]);
  return preload;
}
