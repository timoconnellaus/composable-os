// Picking one of the gym's saved programs or workouts by name, or making a new one with the name typed.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Input } from "@composable-os/ui/components/input";
import { ClipboardListIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { hasWords } from "./library.ts";

export interface Choice {
  id: string;
  name: string;
  detail: string;
}

export function PickDialog({
  title,
  description,
  placeholder,
  choices,
  onPick,
  onNew,
  onClose,
  children,
}: {
  title: string;
  description: string;
  placeholder: string;
  choices: Choice[];
  onPick: (id: string) => void;
  /** Where one can be made here too. */
  onNew?: (name: string) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [typed, setTyped] = useState("");
  const name = typed.trim();
  const found = choices.filter((c) => hasWords(c.name, typed));
  const exact = choices.some((c) => c.name.toLowerCase() === name.toLowerCase());
  const make = name && !exact ? onNew : undefined;
  const line = "h-auto min-h-12 w-full justify-start gap-3 px-3 py-2 text-left whitespace-normal";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const [first] = found;
            if (!name) return;
            if (first) onPick(first.id);
            else make?.(name);
          }}
        >
          <Input
            autoFocus
            autoComplete="off"
            aria-label={placeholder}
            placeholder={placeholder}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <ul className="-mx-3 max-h-72 overflow-y-auto">
            {found.map((c) => (
              <li key={c.id}>
                <Button type="button" variant="ghost" className={line} onClick={() => onPick(c.id)}>
                  <ClipboardListIcon aria-hidden className="text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-sm font-normal text-muted-foreground">
                      {c.detail}
                    </span>
                  </span>
                </Button>
              </li>
            ))}
            {make ? (
              <li>
                <Button type="button" variant="ghost" className={line} onClick={() => make(name)}>
                  <PlusIcon aria-hidden className="text-muted-foreground" />
                  New program: {name}
                </Button>
              </li>
            ) : found.length === 0 ? (
              <li className="px-3 py-4 text-sm text-muted-foreground">Nothing matches</li>
            ) : null}
          </ul>
        </form>
        {children}
      </DialogContent>
    </Dialog>
  );
}
