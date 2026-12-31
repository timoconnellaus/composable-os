// Publish at the top of a program, and the workouts to tick before they go out.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { toast } from "@composable-os/ui/components/sonner";
import { useContext, useId, useState } from "react";
import type { Workout } from "./blocks.ts";
import { WeightUnitContext } from "./context.ts";
import type { PhaseLabel } from "./phases.ts";
import { type Plan, type Row, rowsOf, withPublished } from "./publish.ts";
import { Changes } from "./publish-dialog.tsx";

export interface Publishing {
  now: Plan;
  /** As the people it is for see it. None until some of it is published. */
  given: Plan | undefined;
  /** Who gets it: a person or a class. */
  to: string;
  labels: PhaseLabel[];
  nameOf?: ((workout: Workout, at: number) => string) | undefined;
  onPublish: (given: Plan) => void;
}

/** Nothing at all once everything is published. */
export function PublishProgram({ now, given, to, labels, nameOf, onPublish }: Publishing) {
  const unit = useContext(WeightUnitContext);
  const [asking, setAsking] = useState(false);
  const rows = rowsOf(now, given, {
    ...{ unit, labels },
    nameOf: nameOf ?? ((_, at) => `Workout ${at + 1}`),
  });
  if (rows.length === 0) return null;
  return (
    <div
      data-publish=""
      className="ml-auto flex flex-wrap items-center gap-3 phone:order-2 phone:ml-0 phone:w-full phone:justify-between"
    >
      <Badge variant="secondary">{given ? "Changes not published" : "Not published"}</Badge>
      <Button onClick={() => setAsking(true)}>Publish</Button>
      {asking ? (
        <ChooseDialog
          {...{ to, rows }}
          onClose={() => setAsking(false)}
          onPublish={(ticked) => {
            setAsking(false);
            onPublish(withPublished(now, given, ticked));
            toast(
              ticked.length < rows.length
                ? `Published ${ticked.length} of ${rows.length} to ${to}`
                : `Published to ${to}`,
            );
          }}
        />
      ) : null}
    </div>
  );
}

function ChooseDialog({
  to,
  rows,
  onClose,
  onPublish,
}: {
  to: string;
  rows: Row[];
  onClose: () => void;
  onPublish: (ticked: string[]) => void;
}) {
  const id = useId();
  const [ticked, setTicked] = useState(() => rows.filter((r) => !r.empty).map((r) => r.id));
  const always = rows.filter((r) => r.always).map((r) => r.id);
  const every = ticked.length === rows.length;
  const weeks = [...new Set(rows.map((r) => r.week))];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Publish to {to}</DialogTitle>
          <DialogDescription>What you leave unticked stays unpublished</DialogDescription>
        </DialogHeader>
        <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-1">
          {rows.length > 1 ? (
            <div className="flex items-center gap-3 px-3">
              <Checkbox
                id={id}
                checked={every ? true : ticked.length > 0 ? "indeterminate" : false}
                onCheckedChange={() => setTicked(every ? always : rows.map((r) => r.id))}
              />
              <label htmlFor={id} className="flex min-h-9 flex-1 cursor-pointer items-center">
                Tick all
              </label>
            </div>
          ) : null}
          {weeks.map((week) => (
            <section key={week ?? ""}>
              {week ? <h3 className="mb-2 font-semibold">{week}</h3> : null}
              <ul className="divide-y divide-border rounded-lg border border-border">
                {rows
                  .filter((r) => r.week === week)
                  .map((r) => (
                    <TickRow
                      key={r.id}
                      row={r}
                      ticked={ticked.includes(r.id)}
                      onTick={(on) =>
                        setTicked((all) => [
                          ...all.filter((x) => x !== r.id),
                          ...(on ? [r.id] : []),
                        ])
                      }
                    />
                  ))}
              </ul>
            </section>
          ))}
        </div>
        <DialogFooter>
          <Button
            disabled={ticked.length === 0}
            onClick={() => onPublish(rows.map((r) => r.id).filter((r) => ticked.includes(r)))}
          >
            {every || ticked.length === 0
              ? "Publish"
              : `Publish ${ticked.length} of ${rows.length}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TickRow({
  row: { name, how, changes, empty, always },
  ticked,
  onTick,
}: {
  row: Row;
  ticked: boolean;
  onTick: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <li className="px-3">
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={id}
          checked={ticked}
          disabled={always}
          onCheckedChange={(on) => onTick(on === true)}
        />
        <label
          htmlFor={id}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center font-medium"
        >
          {name}
        </label>
        {how === "other" ? null : (
          <span className="text-sm text-muted-foreground">
            {how === "out" ? "Removed" : empty ? "No exercises" : "New"}
          </span>
        )}
      </div>
      {changes.length > 0 ? (
        <div className="pb-3 pl-3">
          <Changes changes={changes} />
        </div>
      ) : null}
    </li>
  );
}
