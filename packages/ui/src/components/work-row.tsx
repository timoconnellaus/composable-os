// The row of a day's-work screen (stage 86 step 2, U34, U35): one row for a class, a name on a
// roll, an order to send, a thing waiting on Today. Two lines, the first what it is and the second
// what a person needs to act on it; a quiet figure at the end ("12 / 16"); the action on the row
// (U30). Pressing the row opens it where the person is (its sheet), never a page. It keeps its
// two lines at a phone's width: the words truncate, the action never wraps under them.
// `WorkList` is the list, `WorkGroup` a headed part of it ("Now", "Next", "Earlier") and
// `WorkSummary` the line over a queue ("6 to send · the oldest has waited 3 days"). Every word
// comes in from the caller's message file (U32).
import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

/** The rows, divided by a hairline. */
function WorkList({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul data-slot="work-list" className={cn("divide-y", className)} {...props} />;
}

/** A headed part of a day's work: "Now", "Next", "Earlier", with how many it holds. */
function WorkGroup({
  title,
  count,
  quiet = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title: string;
  /** How many it holds, in words or a figure: "3". */
  count?: string | number;
  /** What is over (Earlier): its heading and rows are drawn quieter. */
  quiet?: boolean;
}) {
  return (
    <section
      data-slot="work-group"
      data-quiet={quiet || undefined}
      aria-label={title}
      className={cn("group/work-group grid", className)}
      {...props}
    >
      <div className="flex items-baseline gap-2 px-4 pt-4 pb-1">
        <h3
          className={cn(
            "text-xs font-medium tracking-wide uppercase",
            quiet ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {title}
        </h3>
        {count !== undefined && (
          <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/** The line over a queue: how much waits, the oldest wait, and a way on at the end. */
function WorkSummary({
  title,
  detail,
  action,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  /** "6 to send". The first thing on the screen (U34.2). */
  title: React.ReactNode;
  /** "The oldest has waited 3 days". */
  detail?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div
      data-slot="work-summary"
      className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3", className)}
      {...props}
    >
      <h2 className="text-lg font-semibold tracking-tight tabular-nums">{title}</h2>
      {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
      {action ? <div className="ml-auto flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

interface WorkRowProps extends Omit<React.ComponentProps<"li">, "title"> {
  /** What it is: "5:30 pm · HIIT", "Jess Tan", "#1042 · Jess Tan". */
  title: React.ReactNode;
  /** What a person needs to act on it: "Sam · Studio 1", "Club tee (M), Shaker". */
  detail?: React.ReactNode;
  /** The second line may take two lines (what is in an order) rather than be cut at one. */
  wrap?: boolean;
  /** Shown before the words, part of what is pressed: a time, pictures. */
  leading?: React.ReactNode;
  /** A control before the words that is its own button: a roll's tick. */
  control?: React.ReactNode;
  /** A quiet figure at the end of the words: "12 / 16". */
  meta?: React.ReactNode;
  /** The row's action, at its end (a `RowAction`, a button). */
  action?: React.ReactNode;
  /** Opens the row where the person is (its sheet). Without it the row is not pressed. */
  onOpen?: () => void;
  /** Drawn struck through and quiet: an action held to be made, a name crossed off. */
  struck?: boolean;
  /** Drawn quiet: something over (a class that has finished). */
  quiet?: boolean;
}

/** One row of a day's work. */
function WorkRow({
  title,
  detail,
  wrap = false,
  leading,
  control,
  meta,
  action,
  onOpen,
  struck = false,
  quiet = false,
  className,
  ...props
}: WorkRowProps) {
  const words = (
    <>
      {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span
          data-slot="work-row-title"
          className={cn(
            "truncate text-sm font-medium",
            (struck || quiet) && "font-normal text-muted-foreground",
            struck && "line-through",
          )}
        >
          {title}
        </span>
        {detail ? (
          <span
            data-slot="work-row-detail"
            className={cn(
              "text-xs text-muted-foreground",
              wrap ? "line-clamp-2 break-words" : "truncate",
            )}
          >
            {detail}
          </span>
        ) : null}
      </span>
      {meta ? (
        <span
          data-slot="work-row-meta"
          className="shrink-0 text-sm text-muted-foreground tabular-nums"
        >
          {meta}
        </span>
      ) : null}
    </>
  );
  const body = "flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left";
  return (
    <li data-slot="work-row" className={cn("flex items-center gap-1 px-2", className)} {...props}>
      {control ? <span className="flex shrink-0 items-center">{control}</span> : null}
      {onOpen ? (
        <button
          type="button"
          className={cn(
            body,
            "outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
          )}
          onClick={onOpen}
        >
          {words}
        </button>
      ) : (
        <div className={body}>{words}</div>
      )}
      {action ? <div className="flex shrink-0 items-center pr-2">{action}</div> : null}
    </li>
  );
}

/** Words in a row's second line that need attention ("Health note", "Full"): the one colour. */
function WorkFlag({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="work-flag"
      className={cn("font-medium text-amber-700 dark:text-amber-400", className)}
      {...props}
    />
  );
}

export type { WorkRowProps };
export { WorkFlag, WorkGroup, WorkList, WorkRow, WorkSummary };
