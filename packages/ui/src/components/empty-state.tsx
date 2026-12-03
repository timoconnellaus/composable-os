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

// Ours, not shadcn's: the one "nothing here" of every list and panel, built on `Empty`. It says
// what goes here, written for this screen, and offers the first step (U7, U34.6, L6). The first
// step is required by the type: every use either gives the `action` that starts the first one, or
// names why there is none from here (`noFirstStep`) and says in its description what fills it.

/**
 * Why an empty state offers no first step from here. Each names a case where adding one here is
 * not the answer; the description then says what to do or who fills it.
 */
export type NoFirstStep =
  /** A search or a filter matched nothing: there are records, the question found none. */
  | "nothing-matched"
  /** Customers fill it (their bookings, orders, answers): staff wait for them. */
  | "customers-fill-it"
  /** Made somewhere else (another screen, a tool, the host as things happen): say where. */
  | "made-elsewhere"
  /** This person may not add one: say who can. */
  | "someone-else-adds"
  /** Nothing is due or waiting, which is good news: there is nothing to do. */
  | "all-done";

/** The first step, or the named reason there is none (and then a description is required). */
export type EmptyStateFirstStep =
  | {
      /** What starts the first one: a button or a link ("Add a class type"). */
      action: React.ReactNode;
      noFirstStep?: never;
      description?: React.ReactNode;
    }
  | {
      action?: never;
      /** Why there is no first step from here. */
      noFirstStep: NoFirstStep;
      /** What fills it, or who can, in this screen's words. */
      description: React.ReactNode;
    };

export type EmptyStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  icon?: LucideIcon;
  /** What is not there yet, written for this screen: "No class types yet". */
  title: React.ReactNode;
} & EmptyStateFirstStep;

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  noFirstStep,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <Empty
      data-slot="empty-state"
      data-no-first-step={noFirstStep}
      className={cn("gap-3 border px-6 py-8 md:p-10", className)}
      {...props}
    >
      <EmptyHeader>
        {Icon ? (
          <EmptyMedia variant="icon">
            <Icon aria-hidden />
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
