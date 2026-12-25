// A public site's header: the business's name, its links and one action. A site draws both and
// shows one: SiteHeader with className="max-md:hidden", SiteHeaderPhone with "md:hidden". The
// action and the phone's menu are the caller's (a link or a button of its own).
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ElementType, ReactNode } from "react";

export interface SiteHeaderProps extends Omit<ComponentProps<"div">, "children"> {
  current?: "link1" | "link2" | "none";
  name: string;
  link1: string;
  link1Href: string;
  link?: ElementType<ComponentProps<"a">>;
  link2: string;
  link2Href: string;
  link3: string;
  link3Href: string;
  action?: ReactNode;
  className?: string;
}

export function SiteHeader({
  current = "link1",
  name,
  link1,
  link1Href,
  link: Link = "a",
  link2,
  link2Href,
  link3,
  link3Href,
  action,
  className,
  ...props
}: SiteHeaderProps) {
  return (
    <div
      className={cn("flex gap-7 px-6 items-center h-16 bg-topbar overflow-hidden", className)}
      {...props}
    >
      <span className="shrink-0 font-heading text-lg text-topbar-foreground">{name}</span>
      <div className="min-w-0 flex-1 h-px" />
      <Link
        href={link1Href}
        aria-current={current === "link1" ? "page" : undefined}
        className={cn(
          "shrink-0 text-sm",
          current === "link1" && "font-semibold text-topbar-foreground",
          current !== "link1" && "font-medium text-topbar-muted-foreground",
        )}
      >
        {link1}
      </Link>
      <Link
        href={link2Href}
        aria-current={current === "link2" ? "page" : undefined}
        className={cn(
          "shrink-0 text-sm",
          current !== "link2" && "font-medium text-topbar-muted-foreground",
          current === "link2" && "font-semibold text-topbar-foreground",
        )}
      >
        {link2}
      </Link>
      <Link href={link3Href} className="shrink-0 text-sm font-medium text-topbar-muted-foreground">
        {link3}
      </Link>
      {action && <div className="grid shrink-0 h-9">{action}</div>}
    </div>
  );
}

export interface SiteHeaderPhoneProps extends Omit<ComponentProps<"div">, "children"> {
  name: string;
  menu?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function SiteHeaderPhone({ name, menu, action, className, ...props }: SiteHeaderPhoneProps) {
  return (
    <div
      className={cn("flex gap-4 px-4 items-center h-16 bg-topbar overflow-hidden", className)}
      {...props}
    >
      <span className="shrink-0 font-heading text-lg text-topbar-foreground">{name}</span>
      <div className="min-w-0 flex-1 h-px" />
      {menu && <div className="grid shrink-0">{menu}</div>}
      {action && <div className="grid shrink-0 h-11 min-w-11">{action}</div>}
    </div>
  );
}
