// Empty and error states. Every list and panel uses these, so "nothing here" and "could not load"
// look the same everywhere. The empty state is the shared part (`EmptyState`,
// @composable-os/ui/components/empty-state), the one the blocks use too: a title and description
// written for the screen, and its first step (an action) or the named reason there is none.
import { Button } from "@composable-os/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@composable-os/ui/components/empty";
import {
  type EmptyStateFirstStep,
  EmptyState as EmptyStatePart,
} from "@composable-os/ui/components/empty-state";
import { cn } from "@composable-os/ui/lib/utils";
import { CircleAlertIcon, type LucideIcon, RotateCwIcon } from "lucide-react";
import { errorMessage } from "#/lib/query";

export type { NoFirstStep } from "@composable-os/ui/components/empty-state";

export type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  className?: string;
} & EmptyStateFirstStep;

export function EmptyState(props: EmptyStateProps) {
  return <EmptyStatePart data-testid="empty-state" {...props} />;
}

export interface ErrorStateProps {
  title: string;
  error: unknown;
  /** Shows a "Try again" button. */
  onRetry?: () => void;
  className?: string;
}

/** A load failure: what failed, the error, and "Try again". Announced to screen readers. */
export function ErrorState({ title, error, onRetry, className }: ErrorStateProps) {
  return (
    <Empty
      role="alert"
      data-testid="error-state"
      className={cn(
        "gap-3 border border-solid border-destructive/30 bg-destructive/5 px-6 py-8 md:p-10",
        className,
      )}
    >
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlertIcon aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        <EmptyDescription>{errorMessage(error)}</EmptyDescription>
      </EmptyHeader>
      {onRetry ? (
        <EmptyContent>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCwIcon />
            Try again
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
