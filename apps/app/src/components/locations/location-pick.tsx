// Which location a page is about, for a page that shows one at a time (stage 168). With one open
// location there is nothing to pick and nothing is drawn.
import type { CoreOutput } from "@composable-os/core";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { useOp } from "#/lib/query";

export type Location = CoreOutput<"location.list">["items"][number];

/** The open locations, the main one first; empty while there is one, so nothing names it. */
export function usePickedLocations(): Location[] {
  const { data } = useOp("location.list", {}, { staleTime: 60_000 });
  const open = (data?.items ?? []).filter((l) => l.state === "open");
  return open.length > 1 ? open : [];
}

const ALL = "all";

/** The page's location. With `all`, every location at once can be picked (null). */
export function LocationPick({
  value,
  onChange,
  all = false,
  disabled = false,
  className,
}: {
  /** Null: the main location, or with `all` every one. */
  value: string | null;
  onChange: (location: string | null) => void;
  all?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const locations = usePickedLocations();
  if (!locations.length) return null;
  const chosen = value ?? (all ? ALL : (locations[0]?.id ?? ""));
  return (
    <Select
      value={chosen}
      disabled={disabled}
      onValueChange={(next) => onChange(next === ALL ? null : next)}
    >
      <SelectTrigger aria-label="Location" className={cn("w-fit max-md:h-11", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {all ? <SelectItem value={ALL}>All locations</SelectItem> : null}
        {locations.map((l) => (
          <SelectItem key={l.id} value={l.id}>
            {l.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A page's `?location=`, kept in its address so a link or going back keeps it. */
export const locationSearch = (search: Record<string, unknown>): { location?: string } =>
  typeof search.location === "string" && /^loc_[\w-]{1,60}$/.test(search.location)
    ? { location: search.location }
    : {};
