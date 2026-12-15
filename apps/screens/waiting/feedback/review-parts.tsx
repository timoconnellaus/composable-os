// Review mode's parts (stage 98, the mockups in .kim/mockups/platform/review/): the outline and
// name over a hovered element, a numbered pin, the comment box, a comment in the side panel and
// its thread. New parts beside their mockup; they move into packages/ui once the owner agrees them
// (.kim/plans/2026-12-14-shared-components-in-kim-designs.md).
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronRightIcon, MessageSquareIcon } from "lucide-react";
import type { ReactNode } from "react";

import { type ReviewState, STATE_LABEL } from "./review-states.ts";

export type { ReviewState };

/** A state's colour, as a pin's fill and a badge's dot. */
const STATE_FILL: Record<ReviewState, string> = {
  open: "bg-kind-rose text-white",
  seen: "bg-kind-sky text-white",
  working: "bg-kind-amber text-white",
  fixed: "bg-success text-white",
  done: "bg-muted text-muted-foreground",
};

/**
 * The review toggle in the top bar, beside the bell: off a quiet icon button, on filled in the
 * brand's colour. Its count is the comments waiting for you (a question from the agent), on or off.
 */
export function ReviewToggle({ on, waiting }: { on: boolean; waiting?: number }) {
  return (
    <div className="relative">
      <Button
        variant={on ? "default" : "ghost"}
        size="icon"
        className="size-full"
        aria-label={waiting ? `Review, ${waiting} waiting for you` : "Review"}
        aria-pressed={on}
        data-cos="action:feedback.review"
      >
        <MessageSquareIcon />
      </Button>
      {waiting ? (
        <span className="absolute -top-0.5 left-4.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-kind-rose px-1 text-[10px] font-medium text-white">
          {waiting}
        </span>
      ) : null}
    </div>
  );
}

/** An element's chain of names, the screen first, as one line that wraps at its separators. */
export function NameChain({ names, className }: { names: string[]; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-1 font-mono text-xs", className)}>
      {names.map((name, i) => (
        <span key={name} className="flex items-center gap-x-1">
          {i > 0 && <ChevronRightIcon className="size-3 opacity-60" />}
          <span className={i === names.length - 1 ? "font-semibold" : "opacity-80"}>{name}</span>
        </span>
      ))}
    </span>
  );
}

/** Wraps an element in review mode: hovered, it is outlined and its name shows above it. */
export function ReviewTarget({
  hovered,
  name,
  pin,
  children,
  className,
}: {
  hovered?: boolean;
  name?: string;
  pin?: { n: number; state: ReviewState; waiting?: boolean };
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      {children}
      {hovered && (
        <>
          <div className="pointer-events-none absolute -inset-1 rounded-md border-2 border-primary-ink bg-primary/10" />
          {name && (
            <div className="pointer-events-none absolute -top-8 left-0 z-10 rounded-md bg-foreground px-2 py-1 text-background shadow-md">
              <span className="font-mono text-xs">{name}</span>
            </div>
          )}
        </>
      )}
      {pin && (
        <ReviewPin
          n={pin.n}
          state={pin.state}
          waiting={pin.waiting}
          className="absolute -top-3 -right-3 z-10"
        />
      )}
    </div>
  );
}

/**
 * A numbered pin, coloured by its comment's state; a comment waiting for you (the agent asked
 * something) carries a dot in the brand's colour.
 */
export function ReviewPin({
  n,
  state,
  waiting,
  className,
}: {
  n: number;
  state: ReviewState;
  waiting?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative flex size-6 items-center justify-center rounded-full rounded-bl-none text-xs font-semibold tabular-nums shadow-md ring-2 ring-background",
        STATE_FILL[state],
        className,
      )}
      role="img"
      aria-label={`Comment ${n}, ${waiting ? "waiting for you" : STATE_LABEL[state]}`}
    >
      {n}
      {waiting && (
        <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-primary ring-2 ring-background" />
      )}
    </span>
  );
}

/** A state as a badge: its dot and its word. */
export function StateBadge({ state }: { state: ReviewState }) {
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={cn("size-2 rounded-full", STATE_FILL[state].split(" ")[0])} />
      {STATE_LABEL[state]}
    </Badge>
  );
}

/** The comment box at a new pin: the element's names, the words, and Pin. */
export function ReviewComposer({
  names,
  text,
  className,
}: {
  names: string[];
  text: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-88 flex-col gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg",
        className,
      )}
      data-cos="form:feedback.comment.new"
    >
      <NameChain names={names} className="text-muted-foreground" />
      <Textarea
        aria-label="Comment"
        defaultValue={text}
        className="min-h-24"
        data-cos="field:feedback.comment.words"
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm">
          Cancel
        </Button>
        <Button size="sm" data-cos="action:feedback.commentAdd">
          Pin comment
        </Button>
      </div>
    </div>
  );
}

export interface CommentRow {
  n: number;
  state: ReviewState;
  words: string;
  name: string;
  who: string;
  when: string;
  replies?: number;
  /** The agent's last reply asks you something: the comment waits for your answer. */
  waiting?: boolean;
}

/** One comment in the side panel's list: its pin, words, element and state. */
export function CommentListRow({ row, current }: { row: CommentRow; current?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent",
        current && "bg-accent",
      )}
      data-cos={`row:feedback.comment/${row.n}`}
    >
      <ReviewPin n={row.n} state={row.state} waiting={row.waiting} className="mt-0.5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm">{row.words}</span>
        <span className="truncate font-mono text-xs text-muted-foreground">{row.name}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {row.waiting ? (
            <span className="font-medium text-foreground">Waiting for you</span>
          ) : (
            STATE_LABEL[row.state]
          )}{" "}
          · {row.when}
          {row.replies ? (
            <span>
              · {row.replies} {row.replies === 1 ? "reply" : "replies"}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

/** The comments by screen: each screen's name, then its comments. */
export function CommentGroups({
  groups,
  current,
}: {
  groups: { screen: string; rows: CommentRow[] }[];
  current?: number;
}) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.screen} className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-2 text-xs font-medium text-muted-foreground">
            <span>{group.screen}</span>
            <span className="tabular-nums">{group.rows.length}</span>
          </div>
          {group.rows.map((row) => (
            <CommentListRow key={row.n} row={row} current={row.n === current} />
          ))}
        </div>
      ))}
    </div>
  );
}

export interface ThreadEntry {
  who: string;
  role: "owner" | "agent";
  when: string;
  words?: string;
  /** A move of state this entry made. */
  moved?: ReviewState;
  /** The agent asks something: the comment waits for your answer until you reply. */
  asks?: boolean;
}

/** A comment opened: its words, what it captured, its thread, a reply box and the state actions. */
export function CommentThread({
  row,
  names,
  captured,
  picture,
  thread,
}: {
  row: CommentRow;
  names: string[];
  captured: { label: string; value: string }[];
  picture: ReactNode;
  thread: ThreadEntry[];
}) {
  return (
    <div className="flex flex-col gap-4" data-cos={`record:feedback.comment/${row.n}`}>
      <div className="flex items-start gap-3">
        <ReviewPin n={row.n} state={row.state} waiting={row.waiting} className="mt-0.5 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-sm">{row.words}</p>
          <span className="text-xs text-muted-foreground">
            {row.who} · {row.when}
          </span>
        </div>
      </div>
      <NameChain names={names} className="rounded-md bg-muted px-2 py-1.5 text-muted-foreground" />
      <div className="overflow-hidden rounded-lg border">{picture}</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {captured.map((c) => (
          <div key={c.label} className="contents">
            <dt className="text-muted-foreground">{c.label}</dt>
            <dd className="truncate">{c.value}</dd>
          </div>
        ))}
      </dl>
      <ol className="flex flex-col gap-3 border-t pt-4">
        {thread.map((entry) => (
          <li
            key={`${entry.when}-${entry.who}`}
            className={cn(
              "flex flex-col gap-1",
              entry.asks &&
                "rounded-r-md border-l-2 border-primary-ink bg-primary/10 py-2 pr-2 pl-3",
            )}
          >
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{entry.who}</span>
              {entry.when}
              {entry.moved && <StateBadge state={entry.moved} />}
            </span>
            {entry.words ? <p className="text-sm">{entry.words}</p> : null}
          </li>
        ))}
      </ol>
      <Textarea
        aria-label="Reply"
        placeholder={row.waiting ? "Answer" : "Reply"}
        className={cn("min-h-16", row.waiting && "border-primary-ink ring-[3px] ring-primary/30")}
      />
      <div className="flex items-center justify-end gap-2">
        {row.state === "fixed" && (
          <Button variant="outline" size="sm" data-cos="action:feedback.commentMove.open">
            Reopen
          </Button>
        )}
        <Button size="sm" data-cos="action:feedback.commentMove.done">
          Done
        </Button>
      </div>
    </div>
  );
}
