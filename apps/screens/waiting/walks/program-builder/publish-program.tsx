// Publish at the top of a program, which shows what has changed before it goes out.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { useContext, useState } from "react";
import type { Workout } from "./blocks.ts";
import { WeightUnitContext } from "./context.ts";
import type { PhaseLabel } from "./phases.ts";
import { type Plan, type Row, rowsOf } from "./publish.ts";
import { Changes } from "./publish-dialog.tsx";

export interface Publishing {
  now: Plan;
  /** As the people it is for see it. None until it is published. */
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
        <ShowDialog
          {...{ to, rows, isNew: !given }}
          onClose={() => setAsking(false)}
          onPublish={() => {
            setAsking(false);
            onPublish(now);
            toast(`Published to ${to}`);
          }}
        />
      ) : null}
    </div>
  );
}

function ShowDialog({
  to,
  isNew,
  rows,
  onClose,
  onPublish,
}: {
  to: string;
  isNew: boolean;
  rows: Row[];
  onClose: () => void;
  onPublish: () => void;
}) {
  const weeks = [...new Set(rows.map((r) => r.week))];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Publish to {to}</DialogTitle>
          <DialogDescription className={cn(isNew && "sr-only")}>
            {isNew ? "Everything in it" : "What’s changed since you last published"}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-1">
          {weeks.map((week) => (
            <section key={week ?? ""}>
              {week ? <h3 className="mb-2 font-semibold">{week}</h3> : null}
              <ul className="divide-y divide-border rounded-lg border border-border">
                {rows
                  .filter((r) => r.week === week)
                  .map((r) => (
                    <ChangedRow key={r.id} row={r} />
                  ))}
              </ul>
            </section>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={onPublish}>Publish</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangedRow({ row: { name, how, changes, empty } }: { row: Row }) {
  return (
    <li className="px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 font-medium">{name}</p>
        {how === "other" ? null : (
          <span className={cn("text-sm text-muted-foreground", empty && "text-destructive")}>
            {how === "out" ? "Removed" : empty ? "No exercises" : "New"}
          </span>
        )}
      </div>
      {changes.length > 0 ? (
        <div className="mt-1.5">
          <Changes changes={changes} />
        </div>
      ) : null}
    </li>
  );
}
