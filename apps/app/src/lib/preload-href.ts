// Getting the page behind a link ready before it is followed, for a link whose address is known
// only at run time (HrefLink). The router's own Link does this itself, after the same wait.
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

/**
 * How long a link is hovered or focused before its page is fetched. Passing over a menu's rows
 * takes less than this for each, so it fetches none of them.
 */
export const PRELOAD_DELAY_MS = 100;

/** Fetches the code and data of the page at `href`: its path, and what its address asks for. */
export async function preloadPage(router: AnyRouter, href: string | undefined): Promise<void> {
  // An address of the app only: never a mail or phone link, nor another site.
  if (!href?.startsWith("/") || href.startsWith("//")) return;
  // `href` decides, and its search is read; `to` takes a path only, and would read `?record=` as part
  // of it (its type asks for one). A page that cannot be fetched ahead opens as it would have.
  await router.preloadRoute({ to: ".", href }).catch(() => undefined);
}

export function usePreloadHref(href: string | undefined) {
  const router = useRouter();
  const preload = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    const now = () => {
      cancel();
      void preloadPage(router, href);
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

/**
 * For a list where Enter opens the lit row (search): the lit row's page is fetched ahead, whether
 * the pointer, the arrow keys or new results lit it. Spread the answer on the `Command`; `hrefOf`
 * gives the address a row opens, or nothing for a row that opens no page.
 */
export function usePreloadLit(hrefOf: (value: string) => string | undefined) {
  const [value, onValueChange] = useState("");
  const preload = usePreloadHref(value ? hrefOf(value) : undefined);
  // The hook's own effect drops the wait when the address changes or the list closes.
  useEffect(() => preload.soon(), [preload]);
  return { value, onValueChange };
}
