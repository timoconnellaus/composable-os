// The members list with each person's program (the owner, 2026-12-16, in review): a Program column
// saying what they follow and where they are in it, and a filter for who has none or whose program
// ends soon, the job the Who has what list did. Waits for its build: the list is the platform's,
// with a column and a filter the Programs pack gives it.
import {
  DataTable,
  DataTableCell,
  DataTableHead,
  DataTableRow,
} from "@composable-os/ui/components/data-table";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { Select, SelectTrigger, SelectValue } from "@composable-os/ui/components/select";
import { PanelRow } from "@composable-os/ui/components/side-panel";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";

export interface MemberRow {
  id: string;
  initials: string;
  name: string;
  membership: string;
  /** Their program and where they are in it; empty when they have none. */
  program: string;
  /** Says so in red when it ends within two weeks. */
  endingSoon?: boolean;
  coach: string;
}

export interface MembersProgramsViewProps {
  count: string;
  /** The program filter as chosen. */
  filter: string;
  rows: MemberRow[];
}

export function MembersProgramsView({ count, filter, rows }: MembersProgramsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title="People" count={false} />
      <BodyDesktopGap16
        className="self-stretch"
        content={
          <>
            <PanelRow
              className="max-md:*:flex-wrap"
              content={
                <>
                  <Select>
                    <SelectTrigger className="h-9 w-auto min-w-56 shrink-0">
                      <SelectValue placeholder={filter} />
                    </SelectTrigger>
                  </Select>
                  <span className="text-sm text-muted-foreground">{count}</span>
                </>
              }
            />
            <DataTable
              className="self-stretch"
              heads={
                <>
                  <DataTableHead className="w-64 shrink-0" label="Name" sort="asc" />
                  <DataTableHead className="w-52 shrink-0" label="Membership" />
                  <DataTableHead className="min-w-0 flex-1" label="Program" />
                  <DataTableHead className="w-44 shrink-0" label="Coach" />
                </>
              }
              rows={rows.map((row) => (
                <DataTableRow
                  key={row.id}
                  className="self-stretch"
                  cells={
                    <>
                      <DataTableCell
                        className="w-64 shrink-0"
                        content="person"
                        avatarChildren={row.initials}
                        value={row.name}
                      />
                      <DataTableCell className="w-52 shrink-0" value={row.membership} />
                      {row.program ? (
                        <DataTableCell
                          className="min-w-0 flex-1"
                          content={row.endingSoon ? "destructive" : "text"}
                          value={row.program}
                        />
                      ) : (
                        <DataTableCell className="min-w-0 flex-1" content="empty" />
                      )}
                      <DataTableCell className="w-44 shrink-0" value={row.coach} />
                    </>
                  }
                />
              ))}
            />
          </>
        }
      />
    </div>
  );
}
