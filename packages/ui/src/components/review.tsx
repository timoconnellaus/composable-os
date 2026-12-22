// Review mode's parts (stage 105, ADR 1331; the mockups in .kim/mockups/platform/review/): the
// toggle in the top bar, the outline and name over a hovered element, a numbered pin, the comment
// box, a comment in the side panel and its thread. The app's review mode
// (apps/app/src/components/review/) draws them over the running screen.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronRightIcon, MessageSquareIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

/** A review comment's states (the Feedback pack's), from open to done. */
export type ReviewState = "open" | "seen" | "working" | "fixed" | "done";

/** What a person reads for each state. */
export const REVIEW_STATE_LABEL: Record<ReviewState, string> = {
  open: "Open",
  seen: "Seen",
  working: "Working on it",
  fixed: "Fixed",
  done: "Done",
};

/** A state's colour, as a pin's fill and a badge's dot. */
const STATE_FILL: Record<ReviewState, string> = {
  open: "bg-kind-rose text-white",
  // Dark figures where white would read below 4.5:1 on the fill.
  seen: "bg-kind-sky text-neutral-950",
  working: "bg-kind-amber text-neutral-950",
  fixed: "bg-success text-neutral-950",
  done: "bg-muted text-muted-foreground",
};

/**
 * The review toggle in the top bar, beside the bell: off a quiet icon button, on filled in the
 * brand's colour. Its count is the comments waiting for you (a question from the agent), on or off.
 */
export function ReviewToggle({
  on,
  waiting,
  onToggle,
  keyShortcuts,
  className,
  ...props
}: {
  on: boolean;
  waiting?: number;
  onToggle?: () => void;
  /** The keys that turn it on or off too, for a screen reader (aria-keyshortcuts). */
  keyShortcuts?: string;
} & Omit<ComponentProps<"div">, "children">) {
  return (
    <div className={cn("relative", className)} {...props}>
      <Button
        variant={on ? "default" : "ghost"}
        size="icon"
        className="size-full"
        aria-label={waiting ? `Review, ${waiting} waiting for you` : "Review"}
        aria-pressed={on}
        aria-keyshortcuts={keyShortcuts}
        onClick={onToggle}
      >
        <MessageSquareIcon />
      </Button>
      {waiting ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-0.5 left-4.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-kind-rose px-1 text-[10px] font-medium text-white"
        >
          {waiting}
        </span>
      ) : null}
    </div>
  );
}

/** An element's chain of names, the screen first, as one line that wraps at its separators. */
export function NameChain({ names, className }: { names: readonly string[]; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-1 font-mono text-xs", className)}>
      {names.map((name, i) => (
        <span key={names.slice(0, i + 1).join(" ")} className="flex items-center gap-x-1">
          {i > 0 && <ChevronRightIcon className="size-3 opacity-60" />}
          <span className={i === names.length - 1 ? "font-semibold" : "opacity-80"}>{name}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * The outline and name over the element under the pointer, placed by the caller over the page
 * (its box in the page's pixels). It never takes the pointer.
 */
export function ReviewOutline({
  box,
  name,
  className,
}: {
  box: { left: number; top: number; width: number; height: number };
  name?: string | undefined;
  className?: string;
}) {
  return (
    <div
      className={cn("pointer-events-none fixed", className)}
      style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }}
    >
      <div className="absolute inset-0 rounded-md border-2 border-primary-ink bg-primary/10" />
      {name && (
        <div
          className={cn(
            "absolute left-0 rounded-md bg-foreground px-2 py-1 whitespace-nowrap text-background shadow-md",
            // Clear of the top bar: under the element when there is no room above it.
            box.top < 96 ? "top-full mt-1" : "-top-8",
          )}
        >
          <span className="font-mono text-xs">{name}</span>
        </div>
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
  ...props
}: {
  n: number;
  state: ReviewState;
  waiting?: boolean | undefined;
} & Omit<ComponentProps<"span">, "children">) {
  return (
    <span
      className={cn(
        "relative flex size-6 items-center justify-center rounded-full rounded-bl-none text-xs font-semibold tabular-nums shadow-md ring-2 ring-background",
        STATE_FILL[state],
        className,
      )}
      role="img"
      aria-label={`Comment ${n}, ${waiting ? "waiting for you" : REVIEW_STATE_LABEL[state]}`}
      {...props}
    >
      {n}
      {waiting && (
        <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-primary ring-2 ring-background" />
      )}
    </span>
  );
}

/** A pin that opens its comment. */
export function ReviewPinButton({
  n,
  state,
  waiting,
  onOpen,
  className,
  style,
}: {
  n: number;
  state: ReviewState;
  waiting?: boolean | undefined;
  onOpen: () => void;
  className?: string;
  style?: ComponentProps<"button">["style"];
}) {
  return (
    <button
      type="button"
      className={cn("rounded-full", className)}
      style={style}
      onClick={onOpen}
      aria-label={`Open comment ${n}`}
    >
      <ReviewPin n={n} state={state} waiting={waiting} />
    </button>
  );
}

/** A state as a badge: its dot and its word. */
export function StateBadge({ state }: { state: ReviewState }) {
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={cn("size-2 rounded-full", STATE_FILL[state].split(" ")[0])} />
      {REVIEW_STATE_LABEL[state]}
    </Badge>
  );
}

/** The comment box at a new pin: the element's names, the words, and Pin comment. */
export function ReviewComposer({
  names,
  value,
  onValueChange,
  onCancel,
  onPin,
  busy,
  error,
  className,
  ...props
}: {
  names: readonly string[];
  value: string;
  onValueChange: (value: string) => void;
  onCancel: () => void;
  onPin: () => void;
  busy?: boolean;
  error?: string | null | undefined;
} & Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      className={cn(
        "flex w-88 flex-col gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg",
        className,
      )}
      {...props}
    >
      <NameChain names={names} className="text-muted-foreground" />
      <Textarea
        aria-label="Comment"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && value.trim()) onPin();
          if (e.key === "Escape") onCancel();
        }}
        autoFocus
        className="min-h-24"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={onPin} disabled={busy || !value.trim()}>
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
  /** The pinned element's name. */
  name: string;
  who: string;
  when: string;
  replies?: number;
  /** The agent's last reply asks you something: the comment waits for your answer. */
  waiting?: boolean;
}

/** One comment in the side panel's list: its pin, words, element and state. */
export function CommentListRow({
  row,
  current,
  onOpen,
}: {
  row: CommentRow;
  current?: boolean;
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent",
        current && "bg-accent",
      )}
      onClick={onOpen}
    >
      <ReviewPin n={row.n} state={row.state} waiting={row.waiting} className="mt-0.5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm">{row.words}</span>
        <span className="truncate font-mono text-xs text-muted-foreground">{row.name}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {row.waiting ? (
            <span className="font-medium text-foreground">Waiting for you</span>
          ) : (
            REVIEW_STATE_LABEL[row.state]
          )}
          <span>· {row.when}</span>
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
  onOpen,
}: {
  groups: { screen: string; rows: CommentRow[] }[];
  current?: number | undefined;
  onOpen?: (n: number) => void;
}) {
  return (
    <div className="flex flex-col gap-4 self-stretch">
      {groups.map((group) => (
        <div key={group.screen} className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">{group.screen}</span>
            <span className="tabular-nums">{group.rows.length}</span>
          </div>
          {group.rows.map((row) => (
            <CommentListRow
              key={row.n}
              row={row}
              current={row.n === current}
              onOpen={onOpen ? () => onOpen(row.n) : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export interface ThreadEntry {
  key: string;
  who: string;
  role: "owner" | "agent";
  when: string;
  words?: string | undefined;
  /** A move of state this entry made. */
  moved?: ReviewState | undefined;
  /** The agent asks something: the comment waits for your answer until you reply. */
  asks?: boolean | undefined;
}

/** A comment opened: its words, what it captured, its thread, a reply box and the state actions. */
export function CommentThread({
  row,
  names,
  captured,
  picture,
  thread,
  reply,
  onReplyChange,
  onReply,
  onReopen,
  onDone,
  busy,
  error,
}: {
  row: CommentRow;
  names: readonly string[];
  captured: { label: string; value: string }[];
  picture?: ReactNode;
  thread: ThreadEntry[];
  reply: string;
  onReplyChange: (value: string) => void;
  onReply: () => void;
  onReopen: () => void;
  onDone: () => void;
  busy?: boolean;
  error?: string | null | undefined;
}) {
  return (
    <div className="flex flex-col gap-4 self-stretch">
      <div className="flex items-start gap-3">
        <ReviewPin n={row.n} state={row.state} waiting={row.waiting} className="mt-0.5 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-sm whitespace-pre-wrap">{row.words}</p>
          <span className="text-xs text-muted-foreground">
            {row.who} · {row.when}
          </span>
        </div>
      </div>
      <NameChain names={names} className="rounded-md bg-muted px-2 py-1.5 text-muted-foreground" />
      {picture ? <div className="overflow-hidden rounded-lg border">{picture}</div> : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {captured.map((c) => (
          <div key={c.label} className="contents">
            <dt className="text-muted-foreground">{c.label}</dt>
            <dd className="truncate">{c.value}</dd>
          </div>
        ))}
      </dl>
      {thread.length > 0 && (
        <ol className="flex flex-col gap-3 border-t pt-4">
          {thread.map((entry) => (
            <li
              key={entry.key}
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
              {entry.words ? <p className="text-sm whitespace-pre-wrap">{entry.words}</p> : null}
            </li>
          ))}
        </ol>
      )}
      <Textarea
        aria-label={row.waiting ? "Answer" : "Reply"}
        placeholder={row.waiting ? "Answer" : "Reply"}
        value={reply}
        onChange={(e) => onReplyChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && reply.trim()) onReply();
        }}
        className={cn("min-h-16", row.waiting && "border-primary-ink ring-[3px] ring-primary/30")}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex items-center justify-end gap-2">
        {reply.trim() ? (
          <Button size="sm" variant="outline" onClick={onReply} disabled={busy}>
            {row.waiting ? "Send answer" : "Send reply"}
          </Button>
        ) : null}
        {row.state === "fixed" && (
          <Button variant="outline" size="sm" onClick={onReopen} disabled={busy}>
            Reopen
          </Button>
        )}
        {row.state !== "done" && (
          <Button size="sm" onClick={onDone} disabled={busy}>
            Done
          </Button>
        )}
      </div>
    </div>
  );
}
