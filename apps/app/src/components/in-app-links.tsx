// The links a pack's screen draws are plain `<a href>`s: a block knows no router. Inside this one
// they behave as the app's own (HrefLink): a hover or focus gets the page ready, and a plain click
// opens it without loading the app again. A link to a file, another site or another tab is left as
// it is.
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { type ComponentProps, type SyntheticEvent, useEffect, useRef } from "react";
import { PRELOAD_DELAY_MS, preloadPage } from "#/lib/preload-href";

/** The app's page a link inside leads to, or null for any other link. */
export function pageOfLink(router: AnyRouter, target: EventTarget): string | null {
  const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
  const href = link?.getAttribute("href");
  if (!link || !href?.startsWith("/") || href.startsWith("//")) return null;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const { pathname } = new URL(href, window.location.origin);
  const [matched, , page] = router.getMatchedRoutes(pathname);
  // A page in the shell: a file (/media/…) and a customer's page are the browser's to open.
  return page && page.id !== "/_app" && matched.some((route) => route.id === "/_app") ? href : null;
}

export function InAppLinks({ children, ...props }: ComponentProps<"div">) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const over = useRef<string | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const at = (event: SyntheticEvent) => {
    const href = pageOfLink(router, event.target);
    if (href === over.current) return;
    over.current = href;
    clearTimeout(timer.current);
    if (href) timer.current = setTimeout(() => void preloadPage(router, href), PRELOAD_DELAY_MS);
  };
  const off = () => {
    over.current = null;
    clearTimeout(timer.current);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the links inside are what is used.
    // biome-ignore lint/a11y/useKeyWithClickEvents: a link pressed with Enter is clicked.
    <div
      {...props}
      onMouseOver={at}
      onMouseLeave={off}
      onFocus={at}
      onBlur={off}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        const href = pageOfLink(router, event.target);
        if (!href) return;
        event.preventDefault();
        void router.navigate({ href });
      }}
    >
      {children}
    </div>
  );
}
