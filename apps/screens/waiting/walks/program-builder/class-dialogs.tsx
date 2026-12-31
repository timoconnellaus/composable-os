// Adding and changing a class or a stream from the class plan, and when a program starts. Rooms, places and coaches are set in Classes.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Input } from "@composable-os/ui/components/input";
import { Label } from "@composable-os/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import {
  nextWeeklyTime,
  WeeklyTimes,
  weeklyTimesProblem,
} from "@composable-os/ui/components/weekly-times";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { addDays, dateLine, dayOfKey, heldOf, keyOfDay, type Row, whenOf } from "../model.ts";
import { ClassIcon, LookFields } from "../parts.tsx";
import type { GymClass, Stream } from "./class-plan.ts";
import { Stepper } from "./plan-dialog.tsx";

/** What is typed for a class. */
export interface ClassDetails {
  name: string;
  stream: string;
  rows: Row[];
  days: GymClass["days"];
}

/** Its times as rows: the days with the same start are one row. */
const rowsFor = (c: GymClass): Row[] =>
  c.rows ??
  [...new Set(c.days.flatMap((d) => d.times))].toSorted().map((starts) => ({
    ...{ id: starts, starts, length: "60" },
    days: c.days.filter((d) => d.times.includes(starts)).map((d) => keyOfDay(d.day)),
  }));
const daysFrom = (rows: Row[]): GymClass["days"] =>
  [...new Set(rows.flatMap((r) => r.days.map(dayOfKey)))]
    .toSorted((a, b) => a - b)
    .map((day) => ({
      day,
      times: rows
        .filter((r) => r.days.includes(keyOfDay(day)))
        .map((r) => r.starts)
        .toSorted(),
    }));

/** A short form that opens over the page. */
export function Form({
  title,
  line,
  children,
  footer,
  onSubmit,
  onClose,
}: {
  title: ReactNode;
  line: string;
  children: ReactNode;
  footer: ReactNode;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">{title}</DialogTitle>
          <DialogDescription>{line}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {children}
          <DialogFooter>{footer}</DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NameField({
  name,
  problem,
  onName,
}: {
  name: string;
  problem: string | undefined;
  onName: (name: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Name</Label>
      <Input
        id={id}
        autoComplete="off"
        value={name}
        aria-invalid={!!problem}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(e) => onName(e.target.value)}
      />
      {problem ? (
        <p id={`${id}-problem`} className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** Nothing is wrong until it is sent, but for a name that is taken. */
const nameProblem = (what: string, name: string, taken: string[], sent: boolean) =>
  taken.some((t) => t.toLowerCase() === name.trim().toLowerCase())
    ? `There’s already a ${what} called ${name.trim()}`
    : sent && !name.trim()
      ? "Enter a name"
      : undefined;

export function ClassDialog({
  cls,
  stream: first,
  streams,
  taken,
  onClose,
  onSave,
  onEnd,
}: {
  /** The class being changed. Without one, it is new. */
  cls?: GymClass | undefined;
  /** The stream it is added to. */
  stream: string;
  streams: Stream[];
  taken: string[];
  onClose: () => void;
  onSave: (details: ClassDetails) => void;
  onEnd: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(cls?.name ?? "");
  const [stream, setStream] = useState(first);
  const [rows, setRows] = useState<Row[]>(() =>
    cls ? rowsFor(cls) : [{ ...nextWeeklyTime([], "first"), starts: "06:00" }],
  );
  const [sent, setSent] = useState(false);
  const problem = nameProblem("class", name, taken, sent);
  const its = streams.find((s) => s.id === stream);
  const timesProblem = weeklyTimesProblem(rows);
  return (
    <Form
      title={
        <>
          {its ? <ClassIcon look={its} /> : null}
          {cls ? `Edit ${cls.name}` : `Add a class to ${its?.name ?? ""}`}
        </>
      }
      line={whenOf(heldOf(rows)) || "Choose its days and times"}
      onClose={onClose}
      onSubmit={() => {
        setSent(true);
        if (name.trim() && !problem && !timesProblem)
          onSave({ name: name.trim(), stream, rows, days: daysFrom(rows) });
      }}
      footer={
        <>
          {cls ? (
            <Button
              type="button"
              variant="outline"
              className="mr-auto text-destructive phone:mr-0"
              onClick={onEnd}
            >
              End class
            </Button>
          ) : null}
          <Button type="submit">{cls ? "Save" : "Add class"}</Button>
        </>
      }
    >
      <NameField {...{ name, problem }} onName={setName} />
      {cls ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-stream`}>Stream</Label>
          <Select value={stream} onValueChange={setStream}>
            <SelectTrigger id={`${id}-stream`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {streams.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <ClassIcon look={s} className="size-5 [&_svg]:size-3.5" />
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Days and times</legend>
        <WeeklyTimes value={rows} onChange={setRows} />
        {/* It says itself when a day has the same time twice. */}
        {sent && timesProblem && !timesProblem.endsWith("twice") ? (
          <p role="alert" className="text-sm text-destructive">
            {timesProblem}
          </p>
        ) : null}
      </fieldset>
    </Form>
  );
}

export function StreamDialog({
  stream,
  isNew,
  taken,
  onClose,
  onSave,
  onRemove,
}: {
  stream: Stream;
  isNew: boolean;
  taken: string[];
  onClose: () => void;
  onSave: (stream: Stream) => void;
  /** Undefined while it has classes. */
  onRemove: (() => void) | undefined;
}) {
  const [now, setNow] = useState(stream);
  const [sent, setSent] = useState(false);
  const problem = nameProblem("stream", now.name, taken, sent);
  return (
    <Form
      title={
        <>
          <ClassIcon look={now} />
          {isNew ? "Add a stream" : `Edit ${stream.name}`}
        </>
      }
      line="Classes of the same kind, in one colour"
      onClose={onClose}
      onSubmit={() => {
        setSent(true);
        if (now.name.trim() && !problem) onSave({ ...now, name: now.name.trim() });
      }}
      footer={
        <>
          {onRemove ? (
            <Button
              type="button"
              variant="outline"
              className="mr-auto text-destructive phone:mr-0"
              onClick={onRemove}
            >
              Remove stream
            </Button>
          ) : null}
          <Button type="submit">{isNew ? "Add stream" : "Save"}</Button>
        </>
      }
    >
      <NameField name={now.name} problem={problem} onName={(name) => setNow({ ...now, name })} />
      <LookFields look={now} onLook={(look) => setNow({ ...look, id: now.id, name: now.name })} />
    </Form>
  );
}

/** For a program that hasn't started. */
export function StartDialog({
  name,
  from: first,
  weeks,
  starts,
  onClose,
  onSave,
}: {
  name: string;
  from: string;
  weeks: number;
  /** The Mondays it fits on. */
  starts: string[];
  onClose: () => void;
  onSave: (from: string) => void;
}) {
  const [from, setFrom] = useState(first);
  const at = starts.indexOf(from);
  return (
    <Form
      title={`When ${name} starts`}
      line={`${dateLine(from)} to ${dateLine(addDays(from, 7 * weeks - 1))}`}
      onClose={onClose}
      onSubmit={() => onSave(from)}
      footer={<Button type="submit">Save</Button>}
    >
      <Stepper
        label="Starts"
        text={dateLine(from)}
        less={at > 0 ? () => setFrom(starts[at - 1] ?? from) : undefined}
        more={at < starts.length - 1 ? () => setFrom(starts[at + 1] ?? from) : undefined}
        says={["Start earlier", "Start later"]}
      />
    </Form>
  );
}
