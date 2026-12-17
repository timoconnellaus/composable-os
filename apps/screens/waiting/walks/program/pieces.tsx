// Pieces the program mock-up shares: a block to read, its fields, and saving a block or a session to
// the library.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import { type ComponentProps, useState } from "react";
import { type Part, type Saved, sameIn, setsApart } from "./model.ts";

/** One of a block's fields, typed where it is read; what is long wraps, never cut off. */
export function Cell({ className, ...props }: ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      rows={1}
      className={cn(
        "field-sizing-content min-h-9 resize-none border-transparent px-2 py-1.5 text-sm shadow-none hover:border-input",
        className,
      )}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
      {...props}
    />
  );
}

/** A block's exercises with their sets, to read. */
export function ExerciseLines({ part }: { part: Part }) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {part.exercises.map((e) => (
        <li key={e.id} className="flex flex-col gap-1">
          <div className="flex justify-between gap-3">
            <span>{e.name}</span>
            <span className="text-right text-muted-foreground">{e.levels ? "" : e.sets}</span>
          </div>
          {e.levels?.map((l, i) => (
            <div key={l.id} className="flex gap-3 pl-3">
              <span className="text-muted-foreground">Level {i + 1}</span>
              <span className="flex-1">{l.name}</span>
              <span className="text-right text-muted-foreground">{l.sets}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** A block to read: its name, how it is done, and its exercises. */
export function PartLines({ part }: { part: Part }) {
  return (
    <div className="flex flex-col rounded-md border">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <span className="min-w-0 flex-1 font-medium">{part.name || "Block"}</span>
        <span className="text-sm text-muted-foreground">{part.how}</span>
      </div>
      <div className="px-3 py-2">
        <ExerciseLines part={part} />
      </div>
    </div>
  );
}

export interface Saving {
  kind: Saved["kind"];
  name: string;
  parts: Part[];
}

/** Save to library: its name, then what to do when one with the same exercises is there. */
export function SaveDialog({
  saving,
  library,
  onSave,
  onUpdate,
  onUse,
  onClose,
}: {
  saving: Saving;
  library: Saved[];
  onSave: (name: string) => void;
  onUpdate: (saved: Saved) => void;
  onUse: (saved: Saved) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(saving.name);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);
  const same = sameIn(library, saving.kind, saving.parts);
  const apart = same ? setsApart(saving.parts, same.parts) : [];
  const typed = name.trim();
  const taken = library.some(
    (s) => s.kind === saving.kind && s.name.toLowerCase() === typed.toLowerCase(),
  );
  const saveNew = () => {
    if (taken) {
      setRefused(true);
      setAsking(false);
    } else onSave(typed);
  };
  const choice =
    "flex cursor-pointer flex-col rounded-md border px-3 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        {asking && same ? (
          <>
            <DialogHeader>
              <DialogTitle>This {saving.kind} is already in the library</DialogTitle>
              <DialogDescription>
                {same.name} has the same exercises{apart.length ? ", with different sets" : ""}.
              </DialogDescription>
            </DialogHeader>
            {apart.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-1 font-normal">Exercise</th>
                    <th className="pb-1 font-normal">In the library</th>
                    <th className="pb-1 font-normal">This {saving.kind}</th>
                  </tr>
                </thead>
                <tbody>
                  {apart.map((e) => (
                    <tr key={e.name} className="border-t">
                      <td className="py-1.5 pr-2">{e.name}</td>
                      <td className="py-1.5 pr-2">{e.there}</td>
                      <td className="py-1.5 font-medium">{e.here}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <div className="flex flex-col gap-2">
              <button type="button" className={choice} onClick={() => onUse(same)}>
                <span className="font-medium">Use that one</span>
                <span className="text-sm text-muted-foreground">
                  Puts {same.name} in this program
                </span>
              </button>
              {apart.length ? (
                <button type="button" className={choice} onClick={() => onUpdate(same)}>
                  <span className="font-medium">Update it</span>
                  <span className="text-sm text-muted-foreground">
                    Changes the library. Other programs stay as they are
                  </span>
                </button>
              ) : null}
              <button type="button" className={choice} onClick={saveNew}>
                <span className="font-medium">Save as new</span>
                <span className="text-sm text-muted-foreground">Keeps both in the library</span>
              </button>
            </div>
          </>
        ) : (
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              if (!typed) return;
              if (same && !refused) setAsking(true);
              else saveNew();
            }}
          >
            <DialogHeader>
              <DialogTitle>Save to library</DialogTitle>
              <DialogDescription className="sr-only">
                Name the {saving.kind} and save it
              </DialogDescription>
            </DialogHeader>
            <Field className="grid gap-1.5">
              <FieldLabel htmlFor="saved-name">Name</FieldLabel>
              <Input
                id="saved-name"
                value={name}
                aria-invalid={refused && taken}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setName(e.target.value)}
              />
              {refused && taken ? (
                <FieldError>The library already has {typed}. Choose another name.</FieldError>
              ) : null}
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!typed}>
                Save
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
