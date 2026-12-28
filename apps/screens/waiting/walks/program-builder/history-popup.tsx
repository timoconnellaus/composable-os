// The line that says when someone last did an exercise. A press on it shows every time they have.
import { Button } from "@composable-os/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@composable-os/ui/components/popover";
import { HistoryIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { CardAction } from "./exercise-card.tsx";
import { HistoryChart, type HistoryPoint } from "./history-chart.tsx";
import { onPhone } from "./phone.ts";
import { ago, dateOf, shortDate } from "./when.ts";

/** One time they did it. */
export interface Time extends HistoryPoint {
  /** The level it was, in a progression. */
  level?: string;
}

export interface PastTimes {
  title: string;
  /** "Best: 5 at 62.5 kg, 8 weeks ago". */
  summary: string;
  caption: string;
  /** Oldest first. */
  times: Time[];
  steps?: string[];
  /** What can be done about it, under the rest. */
  actions?: CardAction[];
}

const LINE = "flex items-start gap-1.5 text-left text-sm text-kind-violet tabular-nums";

export function PastLine({ past, children }: { past?: PastTimes; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const line = (
    <>
      <HistoryIcon aria-hidden className="mt-[3px] size-3.5 shrink-0" />
      <span>{children}</span>
    </>
  );
  if (!past) return <p className={LINE}>{line}</p>;
  const { title, summary, caption, times, steps, actions } = past;
  return (
    <Popover modal={onPhone()} open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          // A drag can start on it, as it can on the rest of the card.
          data-opens-card=""
          className={`${LINE} relative z-10 w-fit cursor-pointer rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50`}
        >
          {line}
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-sheet=""
        align="start"
        collisionPadding={16}
        aria-label={title}
        className="flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 text-sm"
      >
        <div>
          <PopoverTitle>{title}</PopoverTitle>
          <p className="text-kind-violet tabular-nums">{summary}</p>
        </div>
        {times.length > 0 ? (
          <>
            <HistoryChart caption={caption} points={times} {...(steps ? { steps } : {})} />
            <ol
              aria-label="Every time, newest first"
              className="-mx-1 max-h-56 overflow-y-auto phone:max-h-none phone:overflow-visible rounded-md px-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {times.toReversed().map((t) => (
                <li
                  key={`${t.day} ${t.level}`}
                  className="flex items-baseline gap-3 phone:py-2.5 phone:text-sm border-t border-border py-1.5 tabular-nums first:border-t-0"
                >
                  <span title={dateOf(t.day)} className="w-14 shrink-0">
                    {shortDate(t.day)}
                  </span>
                  <span className="w-24 shrink-0 text-muted-foreground">{ago(t.day)}</span>
                  <span className="min-w-0">
                    {t.level ? <span className="block font-medium">{t.level}</span> : null}
                    {t.text}
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        {actions?.map((a) => (
          <Button
            key={a.label}
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setOpen(false);
              a.onSelect();
            }}
          >
            {a.label}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
