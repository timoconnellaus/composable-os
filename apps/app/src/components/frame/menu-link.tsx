// A link of the menu. Which page is current is the menu's to say (`current`): a record keeps its
// list current, and an area with pages open is never current itself. The router marks a link from
// the address alone, so its own mark is dropped.
import { createLink } from "@tanstack/react-router";
import { type ComponentProps, forwardRef } from "react";
import { splitRoute } from "#/lib/places";

type AnchorProps = ComponentProps<"a"> & { current?: boolean };

const Anchor = forwardRef<HTMLAnchorElement, AnchorProps>(function Anchor(
  { current = false, "aria-current": _byAddress, children, ...props },
  ref,
) {
  return (
    <a ref={ref} {...props} aria-current={current ? "page" : undefined}>
      {children}
    </a>
  );
});

const AnchorLink = createLink(Anchor);

type Props = Omit<AnchorProps, "href" | "ref"> & { route: string };

export const MenuLink = forwardRef<HTMLAnchorElement, Props>(function MenuLink(
  { route, ...props },
  ref,
) {
  const { path, view } = splitRoute(route);
  return (
    <AnchorLink ref={ref} to={path as never} search={(view ? { view } : {}) as never} {...props} />
  );
});
