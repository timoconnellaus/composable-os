// Where a card is on its pipeline's steps, and the way to move it: the row opens the list of steps
// and endings. An ending is none of the steps, so a card there says its name and no "Step 3 of 4".
import { type BoardStep, stepPlace } from "@composable-os/pack-pipelines/client";
import { ChevronDownIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { cn } from "../ui-utils/utils.ts";

export function CardSteps({
  steps,
  stepId,
  busy,
  onMove,
}: {
  steps: readonly BoardStep[];
  stepId: string | null;
  busy: boolean;
  onMove: (stepId: string) => void;
}) {
  const place = stepPlace(steps, stepId);
  const open = steps.filter((s) => s.type === "open");
  const ends = steps.filter((s) => s.type !== "open");
  const choice = (step: BoardStep) => (
    <DropdownMenuRadioItem key={step.id} value={step.id} className="min-h-11 md:min-h-8">
      {step.name}
    </DropdownMenuRadioItem>
  );
  return (
    <div className="grid gap-1" data-cos="part:pipelines.card.step">
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={busy}
          className="flex min-h-11 w-full items-center gap-2 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
        >
          <span className="min-w-0 flex-1">
            <span className="text-base font-semibold">{place.name ?? "No step"}</span>
            {place.at !== null && (
              <span className="text-sm text-muted-foreground">
                {" "}
                · Step {place.at} of {place.of}
              </span>
            )}
            <span className="sr-only">. Change step</span>
          </span>
          <ChevronDownIcon aria-hidden className="size-5 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
          <DropdownMenuRadioGroup value={stepId ?? ""} onValueChange={onMove}>
            {open.map(choice)}
            {open.length > 0 && ends.length > 0 && <DropdownMenuSeparator />}
            {ends.map(choice)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {place.at !== null && (
        <div aria-hidden className="flex gap-1.5">
          {open.map((step, i) => (
            <span
              key={step.id}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i + 1 < (place.at ?? 0)
                  ? "bg-foreground"
                  : i + 1 === place.at
                    ? "bg-mark"
                    : "bg-border",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
