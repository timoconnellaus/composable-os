// A class's own page ("Bodyweight"; the owner, 2026-12-16: a class type is "a class" on screens):
// when it runs each week, the programs it follows (the class type's queue, ADR 1290, drawn by
// Programs). The gym's booking rules stay in Class settings: only a rule this class has of its own
// shows here (the owner, 2026-12-16). Opened from a class on the timetable and from Class settings.
// Waits for its build (Bookings' class type page, Programs' panel).
import { Button } from "@composable-os/ui/components/button";
import { OutlineGroup, OutlineRow } from "@composable-os/ui/components/outline";
import { PageBack, PageHeader } from "@composable-os/ui/components/page-layout";
import { ChevronLeftIcon, EllipsisIcon, PlusIcon } from "lucide-react";

export interface ClassPageRow {
  id: string;
  label: string;
  title: string;
  facts: string;
  tag?: string;
}

export interface ClassPageViewProps {
  name: string;
  description: string;
  times: ClassPageRow[];
  programs: ClassPageRow[];
  /** The rules this class has of its own, each beside the gym's; none for most classes. */
  ownRules?: string[];
  phone?: boolean;
}

function Rows({ rows, phone }: { rows: ClassPageRow[]; phone: boolean }) {
  return rows.map((r) => (
    <OutlineRow
      key={r.id}
      className="self-stretch"
      label={r.label}
      title={r.title}
      hasFacts={!phone}
      facts={r.facts}
      hasUnder={phone}
      under={<span className="text-sm text-muted-foreground">{r.facts}</span>}
      hasTag={Boolean(r.tag)}
      {...(r.tag ? { tag: r.tag } : {})}
      onPress={() => {}}
    />
  ));
}

function Sentences({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-2 self-stretch px-3 py-3">
      {lines.map((l) => (
        <li key={l} className="text-sm text-foreground">
          {l}
        </li>
      ))}
    </ul>
  );
}

function Add({ label }: { label: string }) {
  return (
    <Button variant="ghost" size="sm" className="self-start text-muted-foreground max-md:h-11">
      <PlusIcon />
      {label}
    </Button>
  );
}

export function ClassPageView({
  name,
  description,
  times,
  programs,
  ownRules = [],
  phone = false,
}: ClassPageViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        back={
          <PageBack href="#">
            <ChevronLeftIcon />
            Timetable
          </PageBack>
        }
        title={name}
        description={description}
        actions={
          <Button
            className="h-9 w-9 max-md:size-11"
            variant="outline"
            size="icon"
            aria-label="More"
          >
            <EllipsisIcon />
          </Button>
        }
      />
      <div className="flex flex-col gap-8 self-stretch px-6 pt-4 pb-10 max-md:px-4">
        <div className="flex flex-col gap-1 self-stretch">
          <OutlineGroup
            className="self-stretch"
            label="When it runs"
            rows={<Rows rows={times} phone={phone} />}
          />
          <Add label="Add a time" />
        </div>
        <div className="flex flex-col gap-1 self-stretch">
          <OutlineGroup
            className="self-stretch"
            label="Program"
            rows={<Rows rows={programs} phone={phone} />}
          />
          <Add label="Add a program" />
        </div>
        {ownRules.length > 0 ? (
          <OutlineGroup
            className="self-stretch"
            label="Different from the gym's rules"
            rows={<Sentences lines={ownRules} />}
          />
        ) : null}
      </div>
    </div>
  );
}
