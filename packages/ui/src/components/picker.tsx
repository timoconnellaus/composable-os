import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { XIcon } from "lucide-react";
import * as React from "react";

// Ours, not shadcn's: picking several from a list, at any length (UI rule U5). Up to seven
// options are all shown, to press on and off. Beyond that it is a search box, with what is chosen
// as chips above it (press a chip to take it off) and the matches below it, never a wall of
// buttons.
const SHOWN_WHOLE = 7;

interface PickerOption {
  value: string;
  label: string;
}

function Picker({
  label,
  options,
  value,
  onValueChange,
  placeholder = "Search",
  className,
}: {
  /** What is being picked, for a screen reader: "Easier versions". */
  label: string;
  options: PickerOption[];
  value: string[];
  onValueChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = React.useState("");
  if (options.length <= SHOWN_WHOLE) {
    return (
      <ToggleGroup
        data-slot="picker"
        type="multiple"
        variant="outline"
        size="sm"
        spacing={1}
        aria-label={label}
        className={cn("flex-wrap rounded-none", className)}
        value={value}
        onValueChange={onValueChange}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  }
  const words = query.trim().toLowerCase();
  const chosen = options.filter((option) => value.includes(option.value));
  const matches = words
    ? options
        .filter((o) => !value.includes(o.value) && o.label.toLowerCase().includes(words))
        .slice(0, SHOWN_WHOLE)
    : [];
  return (
    <div data-slot="picker" className={cn("grid gap-2", className)}>
      {chosen.length ? (
        <ul className="flex flex-wrap gap-1" aria-label={`${label}: chosen`}>
          {chosen.map((option) => (
            <li key={option.value}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="max-sm:min-h-11 pointer-coarse:min-h-11"
                aria-label={`Remove ${option.label}`}
                onClick={() => onValueChange(value.filter((v) => v !== option.value))}
              >
                {option.label}
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        // Enter in a search is not the form's Enter: a picker inside a form must not save it.
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      />
      {words ? (
        matches.length ? (
          <ul className="flex flex-wrap gap-1" aria-label={`${label}: matches`}>
            {matches.map((option) => (
              <li key={option.value}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="max-sm:min-h-11 pointer-coarse:min-h-11"
                  onClick={() => {
                    onValueChange([...value, option.value]);
                    setQuery("");
                  }}
                >
                  {option.label}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing matches.</p>
        )
      ) : null}
    </div>
  );
}

export { Picker, type PickerOption };
