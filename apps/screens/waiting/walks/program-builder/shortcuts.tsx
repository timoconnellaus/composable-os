// The keys a coach can use on the sets, shown by pressing "?".
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Kbd, KbdGroup } from "@composable-os/ui/components/kbd";
import { useEffect, useState } from "react";

const COMMAND = /Mac|iPhone|iPad/.test(navigator.platform) ? "\u2318" : "Ctrl";

const KEYS: { does: string; keys: string[] }[] = [
  { does: "Move around", keys: ["\u2191", "\u2193", "\u2190", "\u2192"] },
  { does: "Next number", keys: ["Tab"] },
  { does: "Edit a number", keys: ["Enter"] },
  { does: "Undo what you typed", keys: ["Esc"] },
  { does: "Warm-up", keys: ["W"] },
  { does: "Drop set", keys: ["D"] },
  { does: "Normal set", keys: ["N"] },
  { does: "Duplicate set", keys: [COMMAND, "D"] },
  { does: "Remove set", keys: ["Delete"] },
];

export function Shortcuts() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "?") return;
      // In a set's number "?" means nothing, so it opens the list there too.
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (at?.closest("input, textarea, [contenteditable]") && at.dataset.cell === undefined)
        return;
      e.preventDefault();
      setOpen(true);
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[1fr_auto] items-center gap-y-3 text-sm">
          {KEYS.map(({ does, keys }) => (
            <div key={does} className="contents">
              <dt>{does}</dt>
              <dd className="text-right">
                <KbdGroup>
                  {keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </KbdGroup>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
