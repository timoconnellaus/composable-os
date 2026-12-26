// "Different at a location" (stage 168, ADR 2280; agreed mock-up:
// .kim/mockups/gym/more-than-one-location/index.html, "What's different there?"): the one way a
// setting says where it isn't the usual. It goes under the setting's own control, reads "Same at
// every location" until something differs, and is not drawn at all while there is one location.
// It keeps no rule: what a location's value does is the host's.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface DifferentPlace {
  id: string;
  name: string;
}

export interface DifferentAtProps<T> {
  /** Every location that is open. With one, nothing is drawn. */
  locations: readonly DifferentPlace[];
  /** What each location that differs has, by its id. */
  value: Readonly<Record<string, T>>;
  onChange: (value: Record<string, T>) => void;
  /** What a location starts from when it is made different: the usual value. */
  start: T;
  /** The setting's control, for one location. `label` names it for a screen reader. */
  children: (at: { value: T; set: (value: T) => void; label: string }) => ReactNode;
  /** What it is, for a screen reader: "Cancelling", "The price". */
  label: string;
  disabled?: boolean;
  className?: string;
}

export function DifferentAt<T>({
  locations,
  value,
  onChange,
  start,
  children,
  label,
  disabled = false,
  className,
}: DifferentAtProps<T>) {
  if (locations.length < 2) return null;
  const own = locations.filter((l) => l.id in value);
  const rest = locations.filter((l) => !(l.id in value));
  const without = (id: string) =>
    onChange(Object.fromEntries(Object.entries(value).filter(([at]) => at !== id)));
  return (
    <div
      data-slot="different-at"
      className={cn("flex w-full flex-col items-start gap-1 text-sm", className)}
    >
      {own.length ? (
        <ul className="flex w-full flex-col gap-2">
          {own.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="min-w-0 wrap-break-word">At {l.name}</span>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {children({
                  value: value[l.id] as T,
                  set: (next) => onChange({ ...value, [l.id]: next }),
                  label: `${label} at ${l.name}`,
                })}
                {disabled ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground max-md:size-11"
                    aria-label={`${label}: the same at ${l.name} as everywhere`}
                    onClick={() => without(l.id)}
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted-foreground">Same at every location</span>
      )}
      {disabled || !rest.length ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" className="-ml-3 max-md:h-11">
              <PlusIcon />
              Different at a location
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {rest.map((l) => (
              <DropdownMenuItem
                key={l.id}
                className="max-md:min-h-11"
                onSelect={() => onChange({ ...value, [l.id]: start })}
              >
                {l.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
