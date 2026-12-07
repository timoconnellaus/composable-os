// The lines that end a member's Details panel (COS-16, the picked mockup B): "Add: Family · Looks
// after · Organisation", one button per empty panel, each opening that panel's add form; and, for
// an admin, "No app account" in place of an empty Customer account panel.
import { Button } from "@composable-os/ui/components/button";
import { Fragment } from "react";
import type { AddablePanel } from "./side-panels.ts";

const LABEL: Record<AddablePanel, string> = {
  family: "Family",
  carers: "Looks after",
  organisation: "Organisation",
};

export function AddPanelsLine({
  add,
  onAdd,
}: {
  add: readonly AddablePanel[];
  onAdd: (panel: AddablePanel) => void;
}) {
  if (!add.length) return null;
  return (
    <p
      className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-dashed pt-3 text-sm text-muted-foreground"
      data-testid="add-panels"
    >
      <span>Add:</span>
      {add.map((panel, i) => (
        <Fragment key={panel}>
          {i > 0 && <span aria-hidden>·</span>}
          <Button variant="link" size="inline" type="button" onClick={() => onAdd(panel)}>
            {LABEL[panel]}
          </Button>
        </Fragment>
      ))}
    </p>
  );
}

export function NoAppAccountLine() {
  return (
    <p className="mt-3 text-sm text-muted-foreground" data-testid="no-app-account">
      No app account
    </p>
  );
}
