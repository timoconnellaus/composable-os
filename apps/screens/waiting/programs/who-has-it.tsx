// Who has a program, on the program (the owner, 2026-12-16, in review: "Who has what" felt like the
// bridge table drawn as a screen). The programs list says who has each one (as its agreed frames
// do); a program's "Who has it" opens a side panel of its assignments: each person or class type,
// where they are in it and its dates, with End, and Assign at the foot. The Who has what tab goes.
// Waits for its build (the Programs slice).
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { PanelGroup, PanelRow } from "@composable-os/ui/components/side-panel";
import {
  ProgramsView,
  type ProgramsViewProps,
} from "../../../../packs/programs/blocks/programs-builder/programs-view";

/** One assignment of the program: who, where they are in it, and when. */
export interface WhoHasItRow {
  id: string;
  who: string;
  where: string;
  dates: string;
}

export interface WhoHasItViewProps {
  list: ProgramsViewProps;
  /** The program whose assignments are open, if one is. */
  open?: {
    title: string;
    summary: string;
    now: WhoHasItRow[];
    before: WhoHasItRow[];
  } | null;
}

function Rows({ rows, end }: { rows: WhoHasItRow[]; end: boolean }) {
  return rows.map((row) => (
    <PanelRow
      key={row.id}
      className="self-stretch"
      content={
        <>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium text-foreground">{row.who}</span>
            <span className="text-sm text-muted-foreground">{`${row.where} · ${row.dates}`}</span>
          </div>
          {end ? (
            <Button variant="ghost" size="sm" className="shrink-0">
              End
            </Button>
          ) : null}
        </>
      }
    />
  ));
}

export function WhoHasItView({ list, open = null }: WhoHasItViewProps) {
  return (
    <>
      <ProgramsView {...list} />
      {open && (
        <Sheet open>
          <SheetContent side="right" size="wide" showCloseButton>
            <SheetHeader>
              <SheetTitle>{open.title}</SheetTitle>
              <SheetDescription>{open.summary}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <PanelGroup
                className="self-stretch"
                label="Has it now"
                content={<Rows rows={open.now} end />}
              />
              {open.before.length ? (
                <PanelGroup
                  className="self-stretch"
                  label="Had it before"
                  content={<Rows rows={open.before} end={false} />}
                />
              ) : null}
            </SheetBody>
            <SheetFooter>
              <Button className="h-9 w-auto self-stretch">Assign</Button>
              <Button className="h-9 w-auto self-stretch" variant="outline">
                Open the program
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
