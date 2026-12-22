// "Give to a person" (stage 101): a published program given to one person from a start date, from
// a client's or an online program's ⋯ menu. The person is found by search (E4); the dates offered
// count from the gym's day. What assigning makes is the host's (`x.programs.assign`).

import { formatDay, plural } from "@composable-os/client";
import { type ProgramsHooks, startDays } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export type GiveHooks = Pick<ProgramsHooks, "useAssign" | "useGymToday" | "usePeople">;

export function GiveProgram({
  programs,
  programId,
  title,
  open,
  onOpenChange,
  onGiven,
}: {
  programs: GiveHooks;
  programId: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Said once it is given: `Assigned version 2: 12 sessions from … to …`. */
  onGiven: (words: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [chosenStart, setStart] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const people = programs.usePeople(search);
  const assign = programs.useAssign();
  const gymToday = programs.useGymToday();
  const starts = gymToday ? startDays(gymToday, false) : [];
  const start = chosenStart || (starts[0]?.value ?? "");
  const give = async () => {
    if (!person || !start) return;
    try {
      const out = await assign.mutateAsync({ programId, personId: person.id, startDate: start });
      onGiven(
        t("gym.programs.assignedVersion", {
          version: out.programVersion,
          sessions: plural(out.sessions, "session"),
          from: formatDay(out.startDate),
          to: formatDay(out.endDate),
        }),
      );
      setPerson(null);
      setSearch("");
      setProblem(null);
      onOpenChange(false);
    } catch (error) {
      setProblem((error as { message?: string }).message ?? t("gym.programs.notAssigned"));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-cos="part:programs.give">
        <Form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void give();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("gym.programs.assignProgram", { program: title })}</DialogTitle>
          </DialogHeader>
          <Field need="required" missing={t("gym.programs.give.personNeeded")} empty={!person}>
            <FieldLabel>{t("gym.programs.give.person")}</FieldLabel>
            <Input
              placeholder={t("gym.programs.searchPeople")}
              value={person ? person.name : search}
              onChange={(e) => {
                setPerson(null);
                setSearch(e.target.value);
              }}
            />
            {!person && search.trim() && people.data?.items.length ? (
              <ul className="flex flex-col">
                {people.data.items.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <Button
                      type="button"
                      className="w-full justify-start"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPerson({ id: p.id, name: p.name ?? p.email ?? p.id })}
                    >
                      {p.name ?? p.email ?? p.id}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </Field>
          <Field>
            <FieldLabel>{t("gym.programs.starts")}</FieldLabel>
            <Select value={start} onValueChange={setStart}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {starts.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit" disabled={!start || assign.isPending}>
              {t("gym.programs.assign")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
