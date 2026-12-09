import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@composable-os/ui/components/empty";
import { cn } from "@composable-os/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";

// Ours, not shadcn's: the one "nothing here" of every list and panel, built on `Empty`. A title,
// an optional icon, a line of text and an action, so an empty list reads the same everywhere.

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  icon?: LucideIcon;
  /** What is not there yet: "No courses yet." */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** What to do about it: a button or a link. */
  action?: React.ReactNode;
}) {
  return (
    <Empty
      data-slot="empty-state"
      className={cn("gap-3 border px-6 py-8 md:p-10", className)}
      {...props}
    >
      <EmptyHeader>
        {Icon ? (
          <EmptyMedia variant="icon" className="mb-0">
            <Icon aria-hidden className="size-4" />
          </EmptyMedia>
        ) : null}
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}

export { EmptyState };
