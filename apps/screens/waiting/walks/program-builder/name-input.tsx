import { Input } from "@composable-os/ui/components/input";
import { useState } from "react";

/** Names something that was just added. Escape empties it. */
export function NameInput({
  label,
  example,
  onName,
}: {
  label: string;
  example: string;
  onName: (name: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <Input
      autoFocus
      data-names-new=""
      aria-label={label}
      placeholder={example}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setName("");
      }}
      onBlur={() => name.trim() && onName(name.trim())}
      className="relative z-10 h-8 w-48"
    />
  );
}
