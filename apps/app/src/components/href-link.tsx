// A link to an app path known only at run time (a record of any object, a notification's href):
// a real <a href> (open in new tab works) that navigates client-side on a plain click, and gets the
// page ready on hover and focus as the router's own Link does.
import { useRouter } from "@tanstack/react-router";
import type { ComponentProps, MouseEvent } from "react";
import { usePreloadHref } from "#/lib/preload-href";

export function HrefLink({
  href,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onTouchStart,
  ...props
}: ComponentProps<"a">) {
  const router = useRouter();
  const preload = usePreloadHref(href);
  return (
    <a
      {...props}
      href={href}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        preload.soon();
      }}
      onMouseLeave={(event) => {
        onMouseLeave?.(event);
        preload.cancel();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        preload.soon();
      }}
      onBlur={(event) => {
        onBlur?.(event);
        preload.cancel();
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        preload.now();
      }}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        if (href === undefined) return;
        event.preventDefault();
        void router.navigate({ href });
      }}
    />
  );
}
