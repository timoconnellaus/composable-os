// A link to a route `places.mine` gives (stage 79 step 6): a path the admin has today, with an
// optional saved view (`?view=`), as a router link so the page changes without a reload.
import { Link, type LinkProps } from "@tanstack/react-router";
import { forwardRef } from "react";
import { splitRoute } from "#/lib/places";

type Props = Omit<LinkProps, "to" | "search" | "params"> &
  React.AnchorHTMLAttributes<HTMLAnchorElement> & { route: string };

export const RouteLink = forwardRef<HTMLAnchorElement, Props>(function RouteLink(
  { route, ...props },
  ref,
) {
  const { path, view } = splitRoute(route);
  return (
    <Link
      ref={ref}
      // The host's routes are the admin's own paths, checked by the e2e specs that open them;
      // the router's types know them only as literals.
      to={path as never}
      search={(view ? { view } : {}) as never}
      {...props}
    />
  );
});
