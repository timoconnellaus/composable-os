// Narrowing the library by body area, equipment and movement: a menu for each, and what is picked under them.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { FILTERS, type LibraryItem, NOTHING_PICKED, type Picked } from "./library.ts";

export function LibraryFilters({
  items,
  picked,
  onPicked,
  counted = false,
}: {
  items: LibraryItem[];
  picked: Picked;
  onPicked: (picked: Picked) => void;
  /** Whether each says how many it has. */
  counted?: boolean;
}) {
  const tags = FILTERS.flatMap(({ of }) => picked[of].map((tag) => ({ of, tag })));
  const toggle = (of: keyof Picked, tag: string) =>
    onPicked({
      ...picked,
      [of]: picked[of].includes(tag) ? picked[of].filter((t) => t !== tag) : [...picked[of], tag],
    });
  return (
    <>
      <div className="flex flex-wrap gap-1.5 phone:-mx-4 phone:flex-nowrap phone:overflow-x-auto phone:px-4">
        {FILTERS.map(({ of, name }) => (
          <DropdownMenu key={of}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1 has-[>svg]:px-2.5">
                {name}
                <ChevronDownIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80">
              {[...new Set(items.flatMap((x) => x[of]))].sort().map((tag) => (
                <DropdownMenuCheckboxItem
                  key={tag}
                  checked={picked[of].includes(tag)}
                  // It stays open, to pick several.
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={() => toggle(of, tag)}
                >
                  {tag}
                  {counted ? (
                    <span className="ml-auto pl-4 text-muted-foreground tabular-nums">
                      {items.filter((x) => x[of].includes(tag)).length}
                    </span>
                  ) : null}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ))}
      </div>
      {tags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map(({ of, tag }) => (
            <Badge key={`${of} ${tag}`} variant="secondary" asChild>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                className="cursor-pointer pointer-coarse:min-h-9"
                onClick={() => toggle(of, tag)}
              >
                {tag}
                <XIcon aria-hidden />
              </button>
            </Badge>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-7"
            onClick={() => onPicked(NOTHING_PICKED)}
          >
            Clear
          </Button>
        </div>
      ) : null}
    </>
  );
}
