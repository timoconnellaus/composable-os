// The line above a block's exercises: its letter, its name if it has one, its two notes and a menu.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, GripVerticalIcon } from "lucide-react";
import { useState } from "react";
import { BLOCK_TYPES, type BlockType } from "./block-types.ts";
import type { Block } from "./blocks.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { NameLine } from "./name-line.tsx";
import { NoteIcon } from "./notes.tsx";

export function BlockHeading({
  block,
  letter,
  alone,
  onChange,
  onType,
  actions,
}: {
  block: Block;
  letter: string;
  /** In the library, where the page has its name at the top. */
  alone?: boolean;
  onChange: (change: Partial<Block>) => void;
  onType: (type: BlockType | undefined) => void;
  actions: CardAction[];
}) {
  const [picking, setPicking] = useState(false);
  return (
    <header
      data-notes=""
      className={cn(
        "group/block flex relative items-center gap-2 pr-4 phone:flex-wrap phone:pr-20 select-none",
        alone ? "min-h-9" : "cursor-grab",
      )}
    >
      <h2 className="sr-only">
        Block {letter}
        {block.name && `, ${block.name}`}
      </h2>
      {alone ? null : (
        <>
          <span
            aria-hidden
            className="grid h-9 min-w-7 shrink-0 place-items-center text-3xl leading-none font-bold"
          >
            <span className="pointer-fine:group-hover/block:hidden">{letter}</span>
            <GripVerticalIcon className="hidden size-6 pointer-fine:group-hover/block:block" />
          </span>
          <NameLine
            key={block.name}
            label={`Name of block ${letter}`}
            placeholder="Name this block"
            name={block.name}
            onName={(name) => onChange({ name })}
          />
        </>
      )}
      {block.type || picking ? (
        <BlockTypeMenu type={block.type} open={picking} onOpen={setPicking} onType={onType} />
      ) : null}
      <span className="flex gap-1">
        <NoteIcon kind="note" exercise={block} onChange={onChange} />
        <NoteIcon kind="coachNote" exercise={block} onChange={onChange} />
      </span>
      <CardMenu
        actions={[
          ...(block.type
            ? []
            : [
                // Once this menu has gone, so the two don't fight over the keys.
                { label: "Set block type", onSelect: () => setTimeout(() => setPicking(true)) },
              ]),
          ...actions,
        ]}
        className="mr-9 ml-auto phone:absolute phone:top-0 phone:right-13 phone:mr-0"
      />
    </header>
  );
}

const NO_TYPE = "No block type";
const TYPES = Object.keys(BLOCK_TYPES) as BlockType[];

function BlockTypeMenu({
  type,
  open,
  onOpen,
  onType,
}: {
  type: BlockType | undefined;
  open: boolean;
  onOpen: (open: boolean) => void;
  onType: (type: BlockType | undefined) => void;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          {type ? BLOCK_TYPES[type].name : NO_TYPE}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={type ?? "none"}
          onValueChange={(v) => onType(TYPES.find((t) => t === v))}
        >
          {TYPES.map((t) => (
            <DropdownMenuRadioItem key={t} value={t}>
              <span>
                {BLOCK_TYPES[t].name}
                <span className="block text-muted-foreground">{BLOCK_TYPES[t].about}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value="none">{NO_TYPE}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
