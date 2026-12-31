// Adding a program to a class: when it starts, how long it runs and what to start from.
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
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { addDays, dateLine } from "../model.ts";
import { lengthOf, weeksLine } from "./class-plan.ts";
import { MOST_WEEKS, type Phase } from "./phases.ts";
import type { Thing } from "./shelf.ts";

export interface Source {
  id: string;
  name: string;
  /** Where it is from. */
  detail: string;
  phases: Phase[];
  turns?: boolean | undefined;
}

/** The saved programs. */
export const fromLibrary = (things: Thing[]): Source[] =>
  things.flatMap(({ id, kind, given }) =>
    kind === "program" && given?.phases
      ? [
          {
            id,
            name: given.name,
            detail: `Library, ${weeksLine(lengthOf(given.phases))}`,
            phases: given.phases,
          },
        ]
      : [],
  );

export function PlanDialog({
  name: cls,
  from: first,
  starts,
  usualAt,
  roomAt,
  sources,
  onClose,
  onAdd,
}: {
  name: string;
  /** The Monday it starts, unless another is chosen. */
  from: string;
  /** The Mondays to choose from. */
  starts: string[];
  /** How long the one before it was. */
  usualAt: (from: string) => number;
  /** The weeks until the next program. */
  roomAt: (from: string) => number | undefined;
  sources: Source[];
  onClose: () => void;
  onAdd: (plan: { name: string; from: string; weeks: number; source: Source | undefined }) => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [start, setStart] = useState("blank");
  const [from, setFrom] = useState(first);
  /** As long as what it starts from, until somebody says. */
  const [asked, setAsked] = useState<number>();
  const source = sources.find((s) => s.id === start);
  const its = source && lengthOf(source.phases);
  const most = Math.min(roomAt(from) ?? 99, Math.max(MOST_WEEKS, its ?? 0));
  const weeks = Math.min(asked ?? its ?? usualAt(from), most);
  const at = starts.indexOf(from);
  const pick = (next: string) => {
    setStart(next);
    setAsked(undefined);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a program to {cls}</DialogTitle>
          <DialogDescription>
            {dateLine(from)} to {dateLine(addDays(from, 7 * weeks - 1))}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            onAdd({ name: name.trim() || source?.name || "", from, weeks, source });
          }}
        >
          <div className="grid grid-cols-2 gap-4">
            <Stepper
              label="Starts"
              text={dateLine(from)}
              less={at > 0 ? () => setFrom(starts[at - 1] ?? from) : undefined}
              more={at < starts.length - 1 ? () => setFrom(starts[at + 1] ?? from) : undefined}
              says={["Start earlier", "Start later"]}
            />
            <Stepper
              label="Runs for"
              text={weeksLine(weeks)}
              less={weeks > 1 ? () => setAsked(weeks - 1) : undefined}
              more={weeks < most ? () => setAsked(weeks + 1) : undefined}
              says={["One week less", "One week more"]}
            />
          </div>
          <StartFrom sources={sources} start={start} onStart={pick} />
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
          <DialogFooter>
            <Button type="submit">Add program</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A choice made a step at a time. */
export function Stepper({
  label,
  text,
  less,
  more,
  says,
}: {
  label: string;
  text: string;
  /** Undefined at the end. */
  less: (() => void) | undefined;
  more: (() => void) | undefined;
  says: [string, string];
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex items-center justify-between rounded-md border border-input">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={says[0]}
          disabled={!less}
          onClick={less}
        >
          <MinusIcon aria-hidden />
        </Button>
        <span aria-live="polite" className="font-semibold tabular-nums">
          {text}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={says[1]}
          disabled={!more}
          onClick={more}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
    </fieldset>
  );
}

/** Blank, or a copy of one of these. */
export function StartFrom({
  sources,
  start,
  onStart,
}: {
  sources: Source[];
  start: string;
  onStart: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label id={id}>Start from</Label>
      <RadioGroup
        aria-labelledby={id}
        value={start}
        onValueChange={onStart}
        className="max-h-64 auto-rows-max gap-0 overflow-y-auto rounded-lg border border-border"
      >
        {[{ id: "blank", name: "Blank", detail: "" }, ...sources].map((s) => (
          <Label
            key={s.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-base last:border-b-0 hover:bg-accent"
          >
            <RadioGroupItem value={s.id} />
            <span className="min-w-0">
              <span className="block font-medium">{s.name}</span>
              {s.detail ? (
                <span className="block text-sm font-normal text-muted-foreground">{s.detail}</span>
              ) : null}
            </span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}
