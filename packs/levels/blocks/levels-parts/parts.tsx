// The small parts every Levels screen shares: a level's belt or coloured mark, how far along
// something is, and what was just done with its Undo. A level's colour is the business's own, so
// its name always stands beside it.
import { t } from "@composable-os/pack-levels/messages";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

/** A belt with its stripes, or a round mark, in a level's colour. */
export function LevelMark({
  level,
  look,
  className,
}: {
  level: { color: string; stripes?: number };
  look: "belt" | "mark";
  className?: string;
}) {
  if (look === "mark") {
    return (
      <span
        aria-hidden="true"
        className={cn("size-5 shrink-0 rounded-full border border-foreground/30", className)}
        style={{ backgroundColor: level.color }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-3 w-11 shrink-0 justify-end gap-0.5 rounded-sm border border-foreground/30 px-1",
        className,
      )}
      style={{ backgroundColor: level.color }}
    >
      {["one", "two", "three", "four"].slice(0, level.stripes ?? 0).map((stripe) => (
        <span key={stripe} className="w-1 border-x border-foreground/40 bg-background" />
      ))}
    </span>
  );
}

/** How far along something is: its name, the count in words, and a bar of it. */
export function Along({
  label,
  words,
  value,
  max,
}: {
  label: string;
  words: string;
  value: number;
  max: number;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{words}</span>
      </div>
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${Math.round((100 * value) / Math.max(max, 1))}%` }}
        />
      </div>
    </div>
  );
}

/** What was just done, and the way back from it. */
export interface Said {
  words: string;
  undo?: (() => Promise<void>) | undefined;
  /** Somewhere to go next. */
  next?: { label: string; go: () => void } | undefined;
}

export function SaidNote({ said, busy }: { said: Said | null; busy?: boolean }) {
  return (
    <div role="status">
      {said ? (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-md border bg-muted px-3 py-1 text-sm">
          <span className="min-w-0 flex-1 basis-40 py-1.5">{said.words}</span>
          {said.undo ? (
            <Button
              variant="link"
              size="touch"
              className="px-2"
              disabled={busy}
              onClick={() => void said.undo?.()}
            >
              {t("levels.undo")}
            </Button>
          ) : null}
          {said.next ? (
            <Button variant="link" size="touch" className="px-2" onClick={said.next.go}>
              {said.next.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
