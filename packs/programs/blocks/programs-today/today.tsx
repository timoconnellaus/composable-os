// A member's day (stage 41): their own sessions on a date, each opened to do it. Built on the
// web base layer and the session block. Which sessions are theirs is the host's (`useToday`).
import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import { sessionNumberLine } from "@composable-os/pack-programs/client";
import { useState } from "react";
import { SessionView } from "../programs-session/session-view.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Starts } from "./starts.tsx";

export function Today({
  programs,
  date,
  onRestDone,
}: {
  programs: Pick<ProgramsHooks, "useMarkSession" | "useSessionLog" | "useToday"> &
    // With these, their online programs that have not started are shown, and a date asked for.
    Partial<Pick<ProgramsHooks, "useStartsMine" | "useKeyDateSet">>;
  /** The member's local date (YYYY-MM-DD); the host's UTC today when left out. */
  date?: string;
  onRestDone?: () => void;
}) {
  const [day, setDay] = useState(date ?? "");
  const today = programs.useToday(day ? { date: day } : {});
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid gap-4" data-testid="today">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Date"
          type="date"
          value={day || today.data?.date || ""}
          onChange={(e) => setDay(e.target.value)}
          className="w-44"
        />
      </div>
      {programs.useStartsMine && programs.useKeyDateSet ? (
        <Starts
          programs={{
            useStartsMine: programs.useStartsMine,
            useKeyDateSet: programs.useKeyDateSet,
          }}
        />
      ) : null}
      {today.isPending ? <PageSkeleton inPage shape="list" label="your day" /> : null}
      {today.error ? <FieldError>We could not load your sessions.</FieldError> : null}
      {today.data && !today.data.sessions.length ? (
        <EmptyState title="Nothing planned for this day." />
      ) : null}
      <ul className="grid gap-2">
        {(today.data?.sessions ?? []).map((s) => (
          <li key={s.id} className="grid gap-2">
            <div className="flex items-center gap-2">
              <Button
                variant={open === s.id ? "default" : "outline"}
                onClick={() => setOpen(open === s.id ? null : s.id)}
              >
                {s.name}
              </Button>
              <span className="text-sm text-muted-foreground">
                {[
                  // A named session keeps its number: an online program is done in order.
                  sessionNumberLine(s),
                  s.programTitle,
                  s.state === "done" ? "done" : s.state === "skipped" ? "skipped" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            {open === s.id ? (
              <SessionView
                programs={programs}
                sessionId={s.id}
                {...(onRestDone ? { onRestDone } : {})}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
