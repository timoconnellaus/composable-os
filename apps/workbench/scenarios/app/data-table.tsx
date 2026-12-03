import { type Filter, personObject, type Sort } from "@composable-os/core/client";
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import { Link } from "@tanstack/react-router";
import { TagIcon, Trash2Icon, UserPlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { DataTable, type ListPage, type ListPageRequest } from "#/components/data-table/data-table";
import { EmptyState } from "#/components/empty-state";
import { PERSON_COLUMNS, PERSON_LIST_DEFAULTS } from "#/components/people/config";
import { initials } from "#/lib/format";
import { callOp } from "#/lib/operations";
import { useUserLabel } from "#/lib/users-adapter";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { PageBox, pageOf } from "../../src/fake/lists.tsx";
import { LONG_PEOPLE, makePeople, type PersonRow, personList, USER_LIST } from "./_lists.ts";

const fetchPeople = (input: ListPageRequest): Promise<ListPage<PersonRow>> =>
  callOp("person.list", input) as Promise<ListPage<PersonRow>>;

/** The People list's table, as the People page draws it (apps/app/src/routes/_app/people). */
function PeopleTable({
  filter,
  total,
  columns = PERSON_LIST_DEFAULTS.columns,
  initialSort = PERSON_LIST_DEFAULTS.sort,
  pendingObject,
  height,
}: {
  filter?: Filter;
  total?: { count: number; capped: boolean };
  columns?: readonly string[];
  initialSort?: Sort;
  pendingObject?: string;
  height?: number;
}) {
  const [sort, setSort] = useState<Sort>(initialSort);
  const userLabel = useUserLabel();
  return (
    <PageBox {...(height ? { height } : {})}>
      <DataTable<PersonRow>
        object={personObject}
        label="People"
        queryKey={["op", "person.list", "table"]}
        fetchPage={fetchPeople}
        columns={columns}
        availableColumns={PERSON_COLUMNS}
        extraFields={["displayName"]}
        sort={sort}
        onSortChange={setSort}
        {...(filter ? { filter } : {})}
        total={total}
        {...(pendingObject ? { pendingObject } : {})}
        onOpen={() => {}}
        renderCell={{
          displayName: (row) => (
            <Link
              to="/people/$id"
              params={{ id: row.id }}
              className="inline-flex min-w-0 items-center gap-2 font-medium hover:underline"
            >
              <Avatar className="size-6">
                <AvatarFallback className="text-[10px]">
                  {initials(row.displayName ?? "")}
                </AvatarFallback>
              </Avatar>
              <span className="truncate">{row.displayName}</span>
            </Link>
          ),
          ownerId: (row) =>
            userLabel(row.ownerId) || <span className="text-muted-foreground">—</span>,
        }}
        bulkActions={({ clear }) => (
          <>
            <Button variant="outline" size="sm" onClick={clear}>
              <TagIcon />
              Tags & owner
            </Button>
            <Button variant="outline" size="sm" onClick={clear}>
              <Trash2Icon />
              Delete
            </Button>
          </>
        )}
        empty={
          <EmptyState
            icon={UsersIcon}
            title="No people yet"
            description="Add the first person to get started."
            action={
              <Button>
                <UserPlusIcon />
                New person
              </Button>
            }
          />
        }
      />
    </PageBox>
  );
}

const PEOPLE_6000 = makePeople(6000);
const PEOPLE_3 = makePeople(3, 21);
const TAGGED: Filter = { field: "tags", op: "eq", value: "lapsed" };
const base = { "user.list": USER_LIST };

export default definePart({
  name: "DataTable",
  source: "apps/app/src/components/data-table/data-table.tsx",
  category: "Lists and views",
  scenarios: {
    "No people yet": {
      note: "No rows and no filter: the list's own empty state, with its action.",
      render: () => <PeopleTable total={{ count: 0, capped: false }} />,
      answers: { ...base, "person.list": { items: [], nextCursor: null } },
    },
    "Three people": {
      render: () => <PeopleTable total={{ count: 3, capped: false }} />,
      answers: { ...base, "person.list": personList(PEOPLE_3) },
    },
    "6,000 people (virtualised, paged by 50)": {
      note: "Scroll it: rows are drawn as they come into view and the next page loads near the end.",
      render: () => <PeopleTable total={{ count: 6000, capped: false }} />,
      answers: { ...base, "person.list": personList(PEOPLE_6000) },
    },
    "Every column": {
      note: "All 13 columns the People list offers: the table scrolls sideways, the name stays put.",
      render: () => <PeopleTable columns={PERSON_COLUMNS} total={{ count: 6000, capped: false }} />,
      answers: { ...base, "person.list": personList(PEOPLE_6000) },
    },
    "Sorted by last updated, newest first": {
      render: () => (
        <PeopleTable
          initialSort={{ field: "updatedAt", direction: "desc" }}
          total={{ count: 6000, capped: false }}
        />
      ),
      answers: {
        ...base,
        "person.list": personList(
          [...PEOPLE_6000].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
        ),
      },
    },
    Loading: {
      render: () => <PeopleTable />,
      answers: { ...base, "person.list": pending() },
    },
    "First page failed": {
      render: () => <PeopleTable />,
      answers: {
        ...base,
        "person.list": new OperationError("internal", "D1_ERROR: database is locked: SQLITE_BUSY"),
      },
    },
    "Next page failed": {
      note: "The first 20 came; the next page failed, so the bar under the table offers Try again.",
      render: () => <PeopleTable total={{ count: 6000, capped: false }} />,
      answers: {
        ...base,
        "person.list": (input: { cursor?: string }) => {
          if (input.cursor)
            throw new OperationError("internal", "The request timed out after 30 seconds.");
          return pageOf(PEOPLE_6000, { limit: 20 });
        },
      },
    },
    "No matches for the filter": {
      render: () => <PeopleTable filter={TAGGED} total={{ count: 0, capped: false }} />,
      answers: { ...base, "person.list": { items: [], nextCursor: null } },
    },
    "Long names and values": {
      render: () => <PeopleTable total={{ count: 3, capped: false }} />,
      answers: { ...base, "person.list": personList(LONG_PEOPLE) },
    },
    "Bulk selection: every loaded row": {
      note: "The header box ticked: the bulk bar, with Select all 6,000 matching.",
      render: () => (
        <Act steps={[{ click: '[aria-label="Select all loaded rows"]' }]}>
          <PeopleTable total={{ count: 6000, capped: false }} />
        </Act>
      ),
      answers: { ...base, "person.list": personList(PEOPLE_6000) },
    },
    "Bulk selection: two rows": {
      render: () => (
        <Act
          steps={[
            { click: '[aria-label="Select row"]' },
            { click: 'tr:nth-child(3) [aria-label="Select row"]' },
          ]}
        >
          <PeopleTable total={{ count: 6000, capped: false }} />
        </Act>
      ),
      answers: { ...base, "person.list": personList(PEOPLE_6000) },
    },
    "Rows waiting for approval": {
      note: "Changes the assistant proposed that wait for a person: a Pending badge on the row.",
      render: () => <PeopleTable pendingObject="person" total={{ count: 3, capped: false }} />,
      answers: {
        ...base,
        "person.list": personList(PEOPLE_3),
        "approval.pendingForRecord": {
          items: [
            {
              recordId: PEOPLE_3[0]?.id ?? "",
              actionId: "act_1",
              changeSetId: "cs_1",
              operation: "person.update",
              action: "update",
              reason: "Mark as lapsed: no visit in 60 days",
              clientName: null,
              createdAt: "2026-03-02T08:00:00.000Z",
            },
          ],
        },
      },
    },
  },
});
