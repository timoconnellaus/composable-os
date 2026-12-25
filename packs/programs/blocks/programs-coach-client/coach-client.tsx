// The coach's view of one client (stage 41): their sessions, newest first, each opened to see what
// was logged and to log on their behalf, and their progress. Built on the web base layer and the
// session and progress blocks. Logging for a client is the host's (`logAdd` with the session's
// person; the row records the coach). A client's own workout ("Lower body, own workout") is there to
// read: it is theirs to change.
import {
  describeDoneSets,
  formatDay,
  type ProgramsHooks,
  sessionFrom,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Progress } from "../programs-progress/progress.tsx";
import { SessionView } from "../programs-session/session-view.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";

export function CoachClient({
  programs,
  personId,
}: {
  programs: Pick<
    ProgramsHooks,
    "useClientSessions" | "useHistory" | "useMarkSession" | "useProgress" | "useSessionLog"
  >;
  personId: string;
}) {
  const sessions = programs.useClientSessions(personId);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid gap-4" data-testid="coach-client">
      <section aria-label="Sessions" className="grid gap-2">
        {sessions.isPending ? <p aria-busy="true">Loading sessions…</p> : null}
        {(sessions.data?.items ?? []).map((s) => {
          const own = s.values.source === "own";
          const name = [
            String(s.values.name ?? ""),
            own ? sessionFrom({ programTitle: null, own }) : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <div key={s.id} className="grid gap-2">
              <div className="flex items-center gap-2 text-sm">
                <Button
                  size="sm"
                  variant={open === s.id ? "default" : "outline"}
                  className="h-auto min-w-0 whitespace-normal text-left"
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                >
                  {formatDay(String(s.values.date ?? ""))} · {name}
                </Button>
                <span className="text-muted-foreground">{String(s.values.state ?? "")}</span>
              </div>
              {open !== s.id ? null : own ? (
                <OwnWorkout programs={programs} sessionId={s.id} personId={personId} />
              ) : (
                <SessionView programs={programs} sessionId={s.id} personId={personId} />
              )}
            </div>
          );
        })}
        {sessions.data && !sessions.data.items.length ? (
          <EmptyState title="No sessions yet: assign a program." />
        ) : null}
      </section>
      <Progress programs={programs} personId={personId} />
    </div>
  );
}

/** A client's own workout: each exercise with the sets they did, to read. */
function OwnWorkout({
  programs,
  sessionId,
  personId,
}: {
  programs: Pick<ProgramsHooks, "useSessionLog">;
  sessionId: string;
  personId: string;
}) {
  const { detail } = programs.useSessionLog({ sessionId, personId });
  if (detail.isPending) return <p aria-busy="true">Loading the workout…</p>;
  if (!detail.data) return <FieldError>{t("gym.own.notLoaded")}</FieldError>;
  const { exercises, logged } = detail.data;
  return (
    <ul className="grid gap-1 text-sm" data-testid="own-workout">
      {exercises.map((e) => {
        const sets = logged.filter((l) => l.exercise === e.id).map((l) => l.actual);
        return (
          <li key={e.id} className="flex flex-wrap justify-between gap-x-4 border-b py-1">
            <span className="font-medium">{e.name}</span>
            <span className="text-muted-foreground">
              {sets.length ? describeDoneSets(sets) : t("gym.own.notDone")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
