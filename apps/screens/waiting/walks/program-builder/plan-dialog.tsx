// Planning a class's next weeks: how many, and what to start from.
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

export interface Source {
  id: string;
  name: string;
  /** Where it is from. */
  detail: string;
  phases: Phase[];
  turns?: boolean | undefined;
}

export function PlanDialog({
  name: cls,
  from,
  usual,
  room,
  sources,
  onClose,
  onAdd,
}: {
  name: string;
  /** A Monday. */
  from: string;
  /** How long the last one was. */
  usual: number;
  /** The weeks until the next thing planned. */
  room: number | undefined;
  sources: Source[];
  onClose: () => void;
  onAdd: (plan: { name: string; weeks: number; source: Source | undefined }) => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [start, setStart] = useState("blank");
  const source = sources.find((s) => s.id === start);
  const most = Math.min(room ?? 99, Math.max(MOST_WEEKS, source ? lengthOf(source.phases) : 0));
  const [weeks, setWeeks] = useState(Math.min(usual, most));
  const pick = (next: string) => {
    setStart(next);
    const one = sources.find((s) => s.id === next);
    setWeeks(Math.min(one ? lengthOf(one.phases) : usual, room ?? 99));
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Plan {cls}</DialogTitle>
          <DialogDescription>
            {dateLine(from)} to {dateLine(addDays(from, 7 * weeks - 1))}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            onAdd({ name: name.trim() || source?.name || "", weeks, source });
          }}
        >
          <fieldset className="flex items-center gap-2">
            <legend className="sr-only">How long</legend>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="One week less"
              disabled={weeks <= 1}
              onClick={() => setWeeks(weeks - 1)}
            >
              <MinusIcon aria-hidden />
            </Button>
            <span aria-live="polite" className="min-w-24 text-center font-semibold tabular-nums">
              {weeksLine(weeks)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="One week more"
              disabled={weeks >= most}
              onClick={() => setWeeks(weeks + 1)}
            >
              <PlusIcon aria-hidden />
            </Button>
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label id={`${id}-start`}>Start from</Label>
            <RadioGroup
              aria-labelledby={`${id}-start`}
              value={start}
              onValueChange={pick}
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
                      <span className="block text-sm font-normal text-muted-foreground">
                        {s.detail}
                      </span>
                    ) : null}
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>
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
            <Button type="submit">Add to plan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
