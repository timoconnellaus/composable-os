// A label the gym adds to its list of phase labels.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Input } from "@composable-os/ui/components/input";
import { Label } from "@composable-os/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { useState } from "react";
import { colourOf } from "./phase-look.ts";
import { COLOURS, type Colour, type PhaseLabel } from "./phases.ts";

export function NewLabel({
  taken,
  onClose,
  onAdd,
}: {
  taken: string[];
  onClose: () => void;
  onAdd: (label: PhaseLabel) => void;
}) {
  const [name, setName] = useState("");
  const [colour, setColour] = useState<Colour>("teal");
  const clash = taken.some((t) => t.toLowerCase() === name.trim().toLowerCase());
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>New label</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !clash)
              onAdd({ id: crypto.randomUUID(), name: name.trim(), colour });
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="label-name">Name</Label>
            <Input
              id="label-name"
              autoFocus
              value={name}
              placeholder="Loading"
              aria-invalid={clash}
              onChange={(e) => setName(e.target.value)}
            />
            {clash ? <p className="text-sm text-destructive">You already have this label</p> : null}
          </div>
          <RadioGroup
            aria-label="Colour"
            className="grid grid-cols-3 gap-3"
            value={colour}
            onValueChange={(v) => setColour(COLOURS.find((c) => c.id === v)?.id ?? colour)}
          >
            {COLOURS.map((c) => (
              <Label key={c.id} className="font-normal">
                <RadioGroupItem value={c.id} />
                <Dot colour={c.id} />
                {c.name}
              </Label>
            ))}
          </RadioGroup>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || clash}>
              Add label
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Dot({ colour }: { colour: Colour | undefined }) {
  return (
    <span
      aria-hidden
      className="size-3 shrink-0 rounded-full"
      style={{ backgroundColor: colourOf(colour) }}
    />
  );
}
