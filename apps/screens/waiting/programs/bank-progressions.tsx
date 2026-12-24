// The exercise bank with the gym's progressions in it (the owner, 2026-12-16, in review: "they're
// just part of the exercise bank"): the Progressions tab goes. A progression lists among the
// exercises with its levels; a filter shows exercises, progressions or both; opening one shows its
// levels in the side panel an exercise uses. Waits for its build (stage 93, the Programs slice).
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { OutlineGroup } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { Select, SelectTrigger, SelectValue } from "@composable-os/ui/components/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { PanelGroup, PanelNote, PanelRow } from "@composable-os/ui/components/side-panel";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { FilterIcon, PlusIcon } from "lucide-react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";
import { ProgramLine } from "../../../../packs/programs/blocks/programs-parts/program-line";

/** A line of the bank: an exercise, or a progression with its levels. */
export interface BankLine {
  id: string;
  title: string;
  /** "Reps · Pull" for an exercise; "Progression · 4 levels" for a progression. */
  types: string;
  /** Its equipment; a progression's first and last level. */
  length: string;
  /** Its level; a progression's range of levels. */
  who: string;
  /** How many programs use it. */
  state: string;
}

/** One level of an open progression. */
export interface BankLevel {
  id: string;
  number: string;
  name: string;
  detail: string;
}

export interface BankProgressionsViewProps {
  /** Which the bank shows: both, exercises or progressions. */
  showing: "both" | "exercises" | "progressions";
  count: string;
  lines: BankLine[];
  /** The progression open in the side panel, if one is. */
  open?: {
    name: string;
    summary: string;
    levels: BankLevel[];
    usedBy: string;
  } | null;
  phone?: boolean;
}

export function BankProgressionsView({
  showing,
  count,
  lines,
  open = null,
  phone = false,
}: BankProgressionsViewProps) {
  const select = (label: string) => (
    <Select>
      <SelectTrigger className="h-9 w-45 shrink-0 max-md:w-full">
        <SelectValue placeholder={label} />
      </SelectTrigger>
    </Select>
  );
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title="Exercise bank"
        count={false}
        actions={
          <>
            <Button variant="outline" className="h-9 max-md:h-11">
              <PlusIcon />
              Add progression
            </Button>
            <Button className="h-9 max-md:h-11">
              <PlusIcon />
              Add exercise
            </Button>
          </>
        }
      />
      <BodyDesktopGap16
        className="self-stretch"
        content={
          <>
            <PanelRow
              className="w-76 max-md:w-full max-md:*:flex-wrap"
              content={
                <>
                  <Input
                    className="h-9 w-80 shrink-0 max-md:h-11 max-md:w-full"
                    placeholder="Search the bank"
                  />
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={showing}
                    aria-label="Show"
                    className="shrink-0"
                  >
                    <ToggleGroupItem value="both">Both</ToggleGroupItem>
                    <ToggleGroupItem value="exercises">Exercises</ToggleGroupItem>
                    <ToggleGroupItem value="progressions">Progressions</ToggleGroupItem>
                  </ToggleGroup>
                  {phone ? (
                    <Button variant="outline" className="h-9 max-md:h-11">
                      <FilterIcon />
                      Filter
                    </Button>
                  ) : (
                    <>
                      {select("All equipment")}
                      {select("All body areas")}
                      {select("All levels")}
                    </>
                  )}
                </>
              }
            />
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={count}
              rows={lines.map((line) => (
                <ProgramLine
                  key={line.id}
                  className="self-stretch"
                  tone="plain"
                  breakpoint={phone ? "phone" : "desktop"}
                  title={line.title}
                  types={line.types}
                  length={line.length}
                  who={line.who}
                  state={line.state}
                />
              ))}
            />
          </>
        }
      />
      {open && (
        <Sheet open>
          <SheetContent side="right" size="wide" showCloseButton>
            <SheetHeader>
              <SheetTitle>{open.name}</SheetTitle>
              <SheetDescription>{open.summary}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <PanelGroup
                className="self-stretch"
                label="Levels"
                content={open.levels.map((level) => (
                  <PanelRow
                    key={level.id}
                    className="self-stretch"
                    content={
                      <>
                        <span className="w-6 shrink-0 text-sm text-muted-foreground tabular-nums">
                          {level.number}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
                          {level.name}
                        </span>
                        <span className="shrink-0 text-sm text-muted-foreground">
                          {level.detail}
                        </span>
                      </>
                    }
                  />
                ))}
              />
              <PanelGroup
                className="self-stretch"
                label="Used in"
                content={<PanelNote className="self-stretch" text={open.usedBy} />}
              />
            </SheetBody>
            <SheetFooter>
              <Button className="h-9 w-auto self-stretch">Edit</Button>
              <Button className="h-9 w-auto self-stretch" variant="outline">
                Cancel
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
