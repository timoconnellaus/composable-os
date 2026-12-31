// Before a saved thing is published: what has changed, and which of the programs using it get that too.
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
import { cn } from "@composable-os/ui/lib/utils";
import { ArrowRightIcon, ChevronDownIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useContext, useId, useState } from "react";
import { WeightUnitContext } from "./context.ts";
import { type Change, type Content, changesOf, type Use } from "./shelf.ts";

export function PublishDialog({
  given,
  next,
  uses,
  onClose,
  onPublish,
}: {
  /** What the library gives out now. */
  given: Content;
  /** What it will, or the same when only the programs are being updated. */
  next: Content;
  uses: Use[];
  onClose: () => void;
  /** With the programs that were ticked. */
  onPublish: (programs: string[]) => void;
}) {
  const unit = useContext(WeightUnitContext);
  const [ticked, setTicked] = useState<string[]>([]);
  const changes = changesOf(given, next, unit);
  const publishing = given !== next;
  const n = ticked.length;
  const updates = `${n} ${n === 1 ? "program" : "programs"}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{publishing ? `Publish ${next.name}` : `Update ${next.name}`}</DialogTitle>
          <DialogDescription className="sr-only">
            What has changed, and the programs that use it
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-1">
          {publishing ? (
            <section>
              <h3 className="mb-2 font-semibold">What’s changed</h3>
              <Changes changes={changes} />
            </section>
          ) : null}
          {uses.length > 0 ? (
            <section>
              <h3 className="font-semibold">Programs using it</h3>
              <p className="mb-2 text-sm text-muted-foreground">Tick the ones to update</p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {uses.map((use) => (
                  <UseRow
                    key={use.program}
                    use={use}
                    changes={changesOf(use.has ?? given, next, unit)}
                    ticked={ticked.includes(use.program)}
                    onTick={(to) =>
                      setTicked((all) => [
                        ...all.filter((p) => p !== use.program),
                        ...(to ? [use.program] : []),
                      ])
                    }
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <DialogFooter>
          <Button disabled={!publishing && n === 0} onClick={() => onPublish(ticked)}>
            {publishing
              ? n > 0
                ? `Publish and update ${updates}`
                : "Publish"
              : `Update ${n > 0 ? updates : "programs"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One that has this version already has nothing to tick. */
function UseRow({
  use,
  changes,
  ticked,
  onTick,
}: {
  use: Use;
  changes: Change[];
  ticked: boolean;
  onTick: (to: boolean) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const current = changes.length === 0;
  return (
    <li>
      <div className="flex min-h-11 items-center gap-3 pl-3">
        <Checkbox
          id={id}
          checked={current || ticked}
          disabled={current}
          onCheckedChange={(to) => onTick(to === true)}
        />
        <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center">
          {use.program}
        </label>
        {current ? (
          <span className="pr-3 text-sm text-muted-foreground">Up to date</span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-label={`What would change in ${use.program}`}
            className="mr-1 text-muted-foreground"
            onClick={() => setOpen(!open)}
          >
            {changes.length} {changes.length === 1 ? "change" : "changes"}
            <ChevronDownIcon
              aria-hidden
              className={cn("transition-transform", open && "rotate-180")}
            />
          </Button>
        )}
      </div>
      {open ? (
        <div className="px-3 pb-3 pl-10">
          <Changes changes={changes} own={use.own} />
        </div>
      ) : null}
    </li>
  );
}

/** Each thing that is different, with what it was. */
export function Changes({ changes, own = {} }: { changes: Change[]; own?: Use["own"] }) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {changes.map((c) => (
        <li key={c.id} className="flex gap-2">
          <span className="grid h-5 w-4 shrink-0 place-items-center">
            {c.how === "in" ? (
              <PlusIcon aria-label="Added" className="size-4 text-success" />
            ) : c.how === "out" ? (
              <MinusIcon aria-label="Removed" className="size-4 text-destructive" />
            ) : null}
          </span>
          <div className="min-w-0">
            <p className="font-medium">{c.name}</p>
            {c.now && own[c.name] ? (
              <p className="tabular-nums">
                {own[c.name]}{" "}
                <span className="text-muted-foreground">stays, changed in this program</span>
              </p>
            ) : c.now ? (
              <p className="flex flex-wrap items-center gap-x-2 tabular-nums">
                <span className="text-muted-foreground">{c.was}</span>
                <ArrowRightIcon aria-label="to" className="size-3.5 text-muted-foreground" />
                {c.now}
              </p>
            ) : c.what ? (
              <p>{c.what}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
