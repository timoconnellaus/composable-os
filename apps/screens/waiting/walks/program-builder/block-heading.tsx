// The line above a block's exercises: its letter, its name if it has one, its two notes and a menu.
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { GripVerticalIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { Block } from "./blocks.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { NoteIcon } from "./notes.tsx";

export function BlockHeading({
  block,
  letter,
  onChange,
  actions,
}: {
  block: Block;
  letter: string;
  onChange: (change: Partial<Block>) => void;
  actions: CardAction[];
}) {
  return (
    <header
      data-notes=""
      className="group/block flex cursor-grab items-center gap-2 pr-4 select-none"
    >
      <h2 className="sr-only">
        Block {letter}
        {block.name && `, ${block.name}`}
      </h2>
      <span
        aria-hidden
        className="grid h-9 min-w-7 shrink-0 place-items-center text-3xl leading-none font-bold"
      >
        <span className="pointer-fine:group-hover/block:hidden">{letter}</span>
        <GripVerticalIcon className="hidden size-6 pointer-fine:group-hover/block:block" />
      </span>
      <BlockName
        key={block.name}
        block={block}
        letter={letter}
        onName={(name) => onChange({ name })}
      />
      <span className="flex gap-1">
        <NoteIcon kind="note" exercise={block} onChange={onChange} />
        <NoteIcon kind="coachNote" exercise={block} onChange={onChange} />
      </span>
      <CardMenu actions={actions} className="mr-9 ml-auto" />
    </header>
  );
}

/** Reads as the name until it is pressed. Escape puts back what was there. */
function BlockName({
  block,
  letter,
  onName,
}: {
  block: Block;
  letter: string;
  onName: (name: string) => void;
}) {
  const [name, setName] = useState(block.name);
  const dropped = useRef(false);
  return (
    <Input
      aria-label={`Name of block ${letter}`}
      placeholder="Name this block"
      value={name}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") dropped.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      onBlur={() => {
        if (dropped.current) setName(block.name);
        else if (name.trim() !== block.name) onName(name.trim());
        dropped.current = false;
      }}
      className={cn(
        "field-sizing-content h-9 w-auto min-w-20 max-w-full border-transparent px-2 text-xl font-semibold shadow-none hover:border-border md:text-xl",
        "placeholder:text-base placeholder:font-normal",
      )}
    />
  );
}
