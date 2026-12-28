// The name of a workout or a block, typed straight into its heading.
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { useRef, useState } from "react";

/** Reads as the name until it is pressed. Escape puts back what was there. Give it the name as its key. */
export function NameLine({
  label,
  placeholder,
  name: kept,
  onName,
}: {
  label: string;
  placeholder: string;
  name: string;
  onName: (name: string) => void;
}) {
  const [name, setName] = useState(kept);
  const dropped = useRef(false);
  return (
    <Input
      aria-label={label}
      placeholder={placeholder}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") dropped.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      onBlur={() => {
        if (dropped.current) setName(kept);
        else if (name.trim() !== kept) onName(name.trim());
        dropped.current = false;
      }}
      className={cn(
        "field-sizing-content h-9 w-auto min-w-20 max-w-full border-transparent px-2 text-xl font-semibold shadow-none hover:border-border md:text-xl",
        "placeholder:text-base placeholder:font-normal",
      )}
    />
  );
}
