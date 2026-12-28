// Naming a block, workout or progression as it is saved for any program.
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
import { useState } from "react";

export function SaveDialog({
  what,
  start,
  taken,
  onClose,
  onSave,
}: {
  what: "block" | "workout" | "progression" | "program";
  /** The name it has now. */
  start: string;
  taken: string[];
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(start);
  const clash = taken.some((t) => t.toLowerCase() === name.trim().toLowerCase());
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Save {what} to library</DialogTitle>
          <DialogDescription>
            Sets, reps, rest and notes are saved with it. Weights aren’t.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !clash) onSave(name.trim());
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="saved-name">Name</Label>
            <Input
              id="saved-name"
              autoFocus
              autoComplete="off"
              value={name}
              aria-invalid={clash}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setName(e.target.value)}
            />
            {clash ? (
              <p className="text-sm text-destructive">
                There’s already a {what} with this name in the library
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || clash}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
