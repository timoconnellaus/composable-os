// A member's online programs that have not started (stage 101): the one that waits for a date of
// theirs asks for it here, and the others say when they start. What waits, and for what, is the
// host's (`useStartsMine`); the date is kept by the host and the program starts by its own rule.
import type { ProgramsHooks } from "@composable-os/pack-programs/client";
import { type StartNote, startNotes } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

type Hooks = Pick<ProgramsHooks, "useStartsMine" | "useKeyDateSet">;

export function Starts({ programs }: { programs: Hooks }) {
  const mine = programs.useStartsMine();
  if (!mine.data) return null;
  const { today } = mine.data;
  const notes = startNotes(mine.data);
  if (!notes.length) return null;
  return (
    <ul className="grid gap-3" data-cos="part:programs.starts">
      {notes.map((note) => (
        <li key={note.assignmentId} className="rounded-lg border border-border p-4">
          <Note programs={programs} note={note} today={today} />
        </li>
      ))}
    </ul>
  );
}

function Note({ programs, note, today }: { programs: Hooks; note: StartNote; today: string }) {
  const keep = programs.useKeyDateSet();
  const [date, setDate] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const ask = note.ask;
  if (!ask) return <p className="text-sm">{note.words}</p>;
  const field = `starts-date-${note.assignmentId}`;
  return (
    <Form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setProblem(null);
        keep
          .mutateAsync({ name: ask.name, date })
          .catch((error: { message?: string }) =>
            setProblem(error.message ?? t("gym.programs.starts.notSaved")),
          );
      }}
    >
      <p className="text-sm font-medium">{note.words}</p>
      <Field className="max-w-xs" need="required" missing={t("gym.programs.starts.dateNeeded")}>
        <FieldLabel htmlFor={field}>{ask.label}</FieldLabel>
        <Input
          id={field}
          type="date"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Field>
      <div>
        <Button type="submit" disabled={keep.isPending}>
          {t("gym.programs.starts.save")}
        </Button>
      </div>
    </Form>
  );
}
