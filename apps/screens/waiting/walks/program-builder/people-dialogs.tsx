// A new program for a person, and when one starts.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { Label } from "@composable-os/ui/components/label";
import { SearchSelect } from "@composable-os/ui/components/search-select";
import { useId, useState } from "react";
import { addDays, dateLine } from "../model.ts";
import { Form } from "./class-dialogs.tsx";
import { daysBetween, lengthOf, mostWorkouts, weeksLine, withWeeks } from "./class-plan.ts";
import {
  blankPhases,
  freeFrom,
  lastDayOf,
  type PersonProgram,
  programsOf,
  stopOf,
  takes,
  timesLine,
} from "./people.ts";
import { MOST_WEEKS } from "./phases.ts";
import { type Source, StartFrom, Stepper } from "./plan-dialog.tsx";
import { TODAY } from "./when.ts";

const NEW_WEEKS = 8;
const NEW_TIMES = 3;

export interface NewProgram {
  person: string;
  name: string;
  from: string;
  weeks: number;
  times: number;
  source: Source | undefined;
}

export function NewProgramDialog({
  person: first,
  people,
  programs,
  sourcesFor,
  onClose,
  onAdd,
}: {
  person: string | undefined;
  people: string[];
  programs: PersonProgram[];
  sourcesFor: (person: string | undefined) => Source[];
  onClose: () => void;
  onAdd: (made: NewProgram) => void;
}) {
  const id = useId();
  const [person, setPerson] = useState(first);
  const [name, setName] = useState("");
  const [start, setStart] = useState("blank");
  /** These follow the person and what it starts from, until somebody says. */
  const [day, setDay] = useState<string>();
  const [long, setLong] = useState<number>();
  const [often, setOften] = useState<number>();
  const [sent, setSent] = useState(false);

  const its = person ? programsOf(programs, person) : [];
  const from = day ?? (person ? freeFrom(programs, person) : TODAY);
  const sources = sourcesFor(person);
  const source = sources.find((s) => s.id === start);
  const next = its.find((p) => p.from > from);
  const room = next && Math.max(1, Math.floor(daysBetween(from, next.from) / 7));
  const most = Math.min(room ?? 99, Math.max(MOST_WEEKS, source ? lengthOf(source.phases) : 0));
  const weeks = Math.min(long ?? (source ? lengthOf(source.phases) : NEW_WEEKS), most);
  const has = source && mostWorkouts(source.phases);
  const times = often ?? Math.min(7, has ?? its.at(-1)?.times ?? NEW_TIMES);
  const cut = its.find((p) => p.from < from && stopOf(programs, p) > from);
  const same = its.find((p) => p.from === from);
  const past = from < TODAY;
  const made: PersonProgram = {
    ...{ id, person: person ?? "", name: "", from, times },
    turns: source?.turns ?? true,
    phases: withWeeks(source?.phases ?? blankPhases(times), weeks),
  };
  return (
    <Form
      title={person ? `New program for ${person}` : "New program"}
      line={`${dateLine(from)} to ${dateLine(lastDayOf([...programs, made], made))}, ${timesLine(times)}`}
      onClose={onClose}
      onSubmit={() => {
        setSent(true);
        if (person && !same && !past)
          onAdd({ person, from, weeks, times, source, name: name.trim() || source?.name || "" });
      }}
      footer={<Button type="submit">Add program</Button>}
    >
      {first ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-who`}>Who it’s for</Label>
          <SearchSelect
            id={`${id}-who`}
            label="Who it’s for"
            placeholder="Choose someone"
            options={people.map((p) => ({ value: p, label: p }))}
            value={person ?? null}
            invalid={sent && !person}
            onValueChange={(to) => {
              setPerson(to ?? undefined);
              setDay(undefined);
              setStart("blank");
            }}
          />
          {sent && !person ? (
            <p role="alert" className="text-sm text-destructive">
              Choose who it’s for
            </p>
          ) : null}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-from`}>Starts</Label>
        <Input
          id={`${id}-from`}
          type="date"
          min={TODAY}
          value={from}
          aria-invalid={past || !!same}
          aria-describedby={`${id}-about`}
          onChange={(e) => e.target.value && setDay(e.target.value)}
        />
        <p id={`${id}-about`} className="text-sm text-muted-foreground empty:hidden">
          {past || same ? (
            <span role="alert" className="text-destructive">
              {past
                ? "Choose today or a later day"
                : `${same?.name || "Another program"} already starts on this day`}
            </span>
          ) : cut ? (
            `${cut.name || "The program before it"} will end ${dateLine(addDays(from, -1))}`
          ) : null}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Stepper
          label="Runs for"
          text={weeksLine(weeks)}
          less={weeks > 1 ? () => setLong(weeks - 1) : undefined}
          more={weeks < most ? () => setLong(weeks + 1) : undefined}
          says={["One week less", "One week more"]}
        />
        <Times times={times} onTimes={setOften} />
        <CarriedOver program={made} />
      </div>
      <StartFrom
        {...{ sources, start }}
        onStart={(to) => {
          setStart(to);
          setLong(undefined);
          setOften(undefined);
        }}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Name (optional)</Label>
        <Input
          id={`${id}-name`}
          autoComplete="off"
          placeholder={source?.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
    </Form>
  );
}

const Times = ({ times, onTimes }: { times: number; onTimes: (times: number) => void }) => (
  <Stepper
    label="Times a week"
    text={String(times)}
    less={times > 1 ? () => onTimes(times - 1) : undefined}
    more={times < 7 ? () => onTimes(times + 1) : undefined}
    says={["Once less", "Once more"]}
  />
);

/** Said when it takes longer than it is, as they train less than its weeks ask for. */
function CarriedOver({ program }: { program: PersonProgram }) {
  const weeks = lengthOf(program.phases);
  const all = takes(program);
  return all > weeks ? (
    <p aria-live="polite" className="col-span-2 text-sm text-muted-foreground">
      Some weeks have {mostWorkouts(program.phases)} workouts. The rest carry over, so it will take{" "}
      {weeksLine(all)}.
    </p>
  ) : null;
}

/** When it starts, while it hasn't, and how many times a week they train. */
export function TimesDialog({
  program,
  programs,
  taken,
  onClose,
  onSave,
}: {
  program: PersonProgram;
  programs: PersonProgram[];
  /** Days another of their programs starts on. */
  taken: string[];
  onClose: () => void;
  onSave: (change: Pick<PersonProgram, "from" | "times">) => void;
}) {
  const id = useId();
  const [from, setFrom] = useState(program.from);
  const [times, setTimes] = useState(program.times);
  const started = program.from <= TODAY;
  const now = { ...program, from, times };
  const all = programs.map((p) => (p === program ? now : p));
  const problem = started
    ? ""
    : from < TODAY
      ? "Choose today or a later day"
      : taken.includes(from)
        ? "Another program already starts on this day"
        : "";
  return (
    <Form
      title={`Edit ${program.name || "program"}`}
      line={`${dateLine(from)} to ${dateLine(lastDayOf(all, now))}${program.turns ? `, ${timesLine(times)}` : ""}`}
      onClose={onClose}
      onSubmit={() => !problem && onSave({ from, times })}
      footer={<Button type="submit">Save</Button>}
    >
      {started ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-from`}>Starts</Label>
          <Input
            id={`${id}-from`}
            type="date"
            min={TODAY}
            value={from}
            aria-invalid={!!problem}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
        </div>
      )}
      {program.turns ? <Times times={times} onTimes={setTimes} /> : null}
      <CarriedOver program={now} />
    </Form>
  );
}
