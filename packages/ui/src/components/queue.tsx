// A queue (stage 86 Parts F and G; the "queue" pattern of U35; D1 to D4): what waits, in its
// order, each row with its action in place. A header says how many wait and in what order; a row
// is a main line, a quiet line under it and the action at its end (a `RowAction`), struck through
// while its action is held (U20); the whole row opens its sheet (U30), a 44px target (D4, U10).
// What is done is behind the switch, and a queue cut short ends in "N more". Plain text
// throughout: colour is the caller's, for what needs attention only (U34.8). It fetches nothing
// and holds no words: every label comes in from the caller's message file (U32). What a queue
// reads and how it groups is the client package's (`queueModel`, `queueQuery`, `groupQueue`,
// `actionFor`).
import { Button } from "@composable-os/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import * as React from "react";

export interface QueueProps extends Omit<React.ComponentProps<"section">, "title"> {
  /** What waits, counted: "6 orders waiting", or a group of it: "To pack · 2". */
  title?: React.ReactNode;
  /** The heading's id, when the caller names it; the section is labelled by it. */
  titleId?: string;
  /** Its order, said quietly beside the count: "Oldest first". */
  note?: React.ReactNode;
  /** At the header's end: the switch, or the link to all of them ("See all orders →"). */
  action?: React.ReactNode;
  /** A slice's own queue on its home, its count the first thing read: a larger heading. */
  size?: "default" | "lg";
  /** Drawn in place of the rows when nothing waits: an `EmptyState`. */
  empty?: React.ReactNode;
}

/** One queue, or one group of it: a card with its count over its rows. */
function Queue({
  title,
  titleId,
  note,
  action,
  size = "default",
  empty,
  className,
  children,
  ...props
}: QueueProps) {
  const ownId = React.useId();
  const id = titleId ?? ownId;
  const header = title != null || note != null || action != null;
  return (
    <section
      data-slot="queue"
      aria-labelledby={title != null ? id : undefined}
      className={cn("overflow-hidden rounded-lg border bg-card text-card-foreground", className)}
      {...props}
    >
      {header && (
        <div
          data-slot="queue-header"
          className="flex min-h-12 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2"
        >
          {title != null && (
            <h2 id={id} className={cn("font-semibold", size === "default" && "text-sm")}>
              {title}
            </h2>
          )}
          {note != null && <span className="text-sm text-muted-foreground">{note}</span>}
          {action != null && <div className="ml-auto flex items-center gap-2">{action}</div>}
        </div>
      )}
      {empty ?? children}
    </section>
  );
}

/** The rows of a queue, in its order. */
function QueueRows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul data-slot="queue-rows" className={cn("flex flex-col", className)} {...props} />;
}

export interface QueueRowProps extends Omit<React.ComponentProps<"li">, "title"> {
  /** The main line: who or what waits ("#1042 · Jess Tan · Club tee (M)"). */
  title: React.ReactNode;
  /** The quiet line under it: what the action depends on and how long ("Post · 2 days"). */
  detail?: React.ReactNode;
  /** Before the lines: a picture or an avatar, where the thing has one. */
  media?: React.ReactNode;
  /** At the row's end: its action in place, a `RowAction`. */
  action?: React.ReactNode;
  /** Its action is held to be made (or being sent): the row is struck through. */
  held?: boolean;
  /** The whole row opens its sheet. Without it the row is read, not pressed. */
  onOpen?: () => void;
}

/** One waiting item: its lines, opened by a press anywhere on them, and its action. */
function QueueRow({
  title,
  detail,
  media,
  action,
  held = false,
  onOpen,
  className,
  ...props
}: QueueRowProps) {
  const lines = (
    <>
      {media != null && (
        <span data-slot="queue-row-media" className="flex shrink-0 items-center">
          {media}
        </span>
      )}
      <span className="grid min-w-0 gap-0.5">
        <span className={cn("text-sm break-words", held && "line-through")}>{title}</span>
        {detail != null && detail !== "" && (
          <span className="text-xs text-muted-foreground">{detail}</span>
        )}
      </span>
    </>
  );
  const open =
    "h-auto min-h-11 min-w-0 flex-1 justify-start gap-3 px-2 py-1 text-left font-normal whitespace-normal";
  return (
    <li
      data-slot="queue-row"
      data-held={held ? "" : undefined}
      className={cn(
        "flex min-h-14 items-center gap-3 border-t px-2 py-2 first:border-t-0",
        className,
      )}
      {...props}
    >
      {onOpen ? (
        <Button
          variant="ghost"
          className={cn(open, held && "text-muted-foreground")}
          onClick={onOpen}
        >
          {lines}
        </Button>
      ) : (
        <div className={cn("flex items-center", open, held && "text-muted-foreground")}>
          {lines}
        </div>
      )}
      {action != null && (
        <div data-slot="queue-row-action" className="flex shrink-0 items-center">
          {action}
        </div>
      )}
    </li>
  );
}

/** Which of a queue is shown: what waits, or what is done. */
export type QueueShown = "waiting" | "done";

export interface QueueSwitchProps {
  value: QueueShown;
  onValueChange: (value: QueueShown) => void;
  /** The switch's name for a screen reader: "Show". */
  label: string;
  /** "Waiting". */
  waitingLabel: React.ReactNode;
  /** "Done". */
  doneLabel: React.ReactNode;
  className?: string;
}

/** What waits, or what is done (D3): the done ones are one press away, never in the way. */
function QueueSwitch({
  value,
  onValueChange,
  label,
  waitingLabel,
  doneLabel,
  className,
}: QueueSwitchProps) {
  return (
    <ToggleGroup
      data-slot="queue-switch"
      type="single"
      variant="outline"
      value={value}
      onValueChange={(next) => next && onValueChange(next as QueueShown)}
      aria-label={label}
      className={className}
    >
      <ToggleGroupItem value="waiting" className="px-3 max-sm:h-11">
        {waitingLabel}
      </ToggleGroupItem>
      <ToggleGroupItem value="done" className="px-3 max-sm:h-11">
        {doneLabel}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

/** Under a queue cut short: how many more wait, as a link or a button to all of them. */
function QueueMore({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="queue-more"
      className={cn(
        "flex min-h-11 items-center border-t px-4 py-1 text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Queue, QueueMore, QueueRow, QueueRows, QueueSwitch };
