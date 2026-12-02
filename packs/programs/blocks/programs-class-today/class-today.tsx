// A class type's session for a day (stage 41): its plan with every level, for a member to choose
// the level they take and log their numbers, or for a coach running the class. Built on the web
// base layer and the session block. Which sessions a class has, and what a member reads of them
// (the coach's notes left out), are the host's (`useClassToday`).
import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import { useState } from "react";
import { SessionView } from "../programs-session/session-view.tsx";
import { DatePicker } from "../ui-date-time-picker/date-time-picker.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export function ClassToday({
  programs,
  classTypeId,
  date,
}: {
  programs: Pick<
    ProgramsHooks,
    "useClassToday" | "useClassTypes" | "useMarkSession" | "useSessionLog"
  >;
  classTypeId?: string;
  date?: string;
}) {
  const types = programs.useClassTypes();
  const [chosen, setChosen] = useState(classTypeId ?? "");
  const [day, setDay] = useState(date ?? "");
  const id = chosen || String(types.data?.items[0]?.id ?? "");
  const classes = programs.useClassToday({
    classTypeId: id || "none",
    ...(day ? { date: day } : {}),
  });
  return (
    <div className="grid gap-4" data-testid="class-today">
      <div className="flex flex-wrap gap-2">
        <Select value={id} onValueChange={setChosen}>
          <SelectTrigger aria-label="Class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(types.data?.items ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {String(t.values.name ?? "A class type")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DatePicker
          aria-label="Date"
          value={day || classes.data?.date || ""}
          onValueChange={setDay}
          className="w-44"
          required
        />
      </div>
      {classes.isPending ? <p aria-busy="true">Loading the class…</p> : null}
      {classes.data && !classes.data.sessions.length ? (
        <EmptyState
          title="No class session on this day"
          noFirstStep="made-elsewhere"
          description="The class's plan shows here on each day its program has a session."
        />
      ) : null}
      {(classes.data?.sessions ?? []).map((s) => (
        <SessionView key={s.id} programs={programs} sessionId={s.id} />
      ))}
    </div>
  );
}
