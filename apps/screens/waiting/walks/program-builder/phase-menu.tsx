// A phase's three dots: its label, its number of weeks and what else can be done with it.
import { Button } from "@composable-os/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { EllipsisIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import type { CardAction } from "./exercise-card.tsx";
import { Dot } from "./new-label.tsx";
import { MOST_WEEKS, type Phase, type PhaseLabel } from "./phases.ts";
import { onPhone } from "./phone.ts";

export function PhaseMenu({
  phase,
  name,
  labels,
  onLabel,
  onNewLabel,
  onLength,
  actions,
}: {
  phase: Phase;
  name: string;
  labels: PhaseLabel[];
  onLabel: (label: string | undefined) => void;
  onNewLabel: () => void;
  onLength: (weeks: number) => void;
  actions: CardAction[];
}) {
  const [open, setOpen] = useState(false);
  const length = phase.weeks.length;
  return (
    // Over the whole page on a phone, so a press beside it only closes it.
    <Popover open={open} onOpenChange={setOpen} modal={onPhone()}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`More for ${name}`}
          title="More"
          className="text-muted-foreground"
        >
          <EllipsisIcon aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        onCloseAutoFocus={(e) => {
          // A form opened from here has the keys by now.
          if (document.activeElement !== document.body) e.preventDefault();
        }}
        data-sheet=""
        align="start"
        aria-label={name}
        className="flex w-60 flex-col gap-1 p-2"
      >
        <div className="flex items-center justify-between py-1 pl-2 text-sm font-medium">
          Weeks
          <span className="flex items-center">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="One week less"
              disabled={length <= 1}
              onClick={() => onLength(length - 1)}
            >
              <MinusIcon aria-hidden />
            </Button>
            <output className="w-7 text-center tabular-nums">{length}</output>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="One week more"
              disabled={length >= MOST_WEEKS}
              onClick={() => onLength(length + 1)}
            >
              <PlusIcon aria-hidden />
            </Button>
          </span>
        </div>
        <hr className="-mx-2 border-border" />
        <RadioGroup
          aria-label="Label"
          className="gap-0 py-1"
          value={phase.label ?? "none"}
          onValueChange={(v) => onLabel(v === "none" ? undefined : v)}
        >
          {[...labels, { id: "none", name: "No label", colour: undefined }].map((l) => (
            // biome-ignore lint/a11y/noLabelWithoutControl: the radio button is in it
            <label
              key={l.id}
              className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-accent pointer-coarse:min-h-11"
            >
              <RadioGroupItem value={l.id} />
              <Dot colour={l.colour} />
              {l.name}
            </label>
          ))}
        </RadioGroup>
        <MenuButton
          onPress={() => {
            setOpen(false);
            onNewLabel();
          }}
        >
          New label
        </MenuButton>
        <hr className="-mx-2 border-border" />
        {actions.map((a) => (
          <MenuButton
            key={a.label}
            onPress={() => {
              setOpen(false);
              a.onSelect();
            }}
          >
            {a.label}
          </MenuButton>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function MenuButton({ onPress, children }: { onPress: () => void; children: string }) {
  return (
    <Button variant="ghost" size="sm" className="justify-start px-2 font-normal" onClick={onPress}>
      {children}
    </Button>
  );
}
