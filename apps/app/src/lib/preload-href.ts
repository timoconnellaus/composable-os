// Getting the page behind a link ready before it is followed, for a link whose address is known
// only at run time (HrefLink). The router's own Link does this itself, after the same wait.
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

/**
 * How long a link is hovered or focused before its page is fetched. Passing over a menu's rows
 * takes less than this for each, so it fetches none of them.
 */
export const PRELOAD_DELAY_MS = 100;
/**
 * The same for the first result of a search, lit by itself as its results come: longer than from
 * one letter to the next, so a page is fetched for what was typed and not for each letter of it.
 */
const LIT_BY_ITSELF_MS = 400;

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
    const soon = (ms = PRELOAD_DELAY_MS) => {
      cancel();
      timer = setTimeout(now, ms);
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
  const chosen = useRef(false);
  useEffect(() => preload.soon(chosen.current ? PRELOAD_DELAY_MS : LIT_BY_ITSELF_MS), [preload]);
  return {
    value,
    onValueChange,
    onPointerMoveCapture: () => {
      chosen.current = true;
    },
    // The arrows choose a row; a letter typed asks for new ones.
    onKeyDownCapture: (event: KeyboardEvent) => {
      chosen.current = event.key.startsWith("Arrow");
    },
  };
}
