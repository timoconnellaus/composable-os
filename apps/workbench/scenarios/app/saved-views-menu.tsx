import { personObject } from "@composable-os/core/client";
import { PERSON_LIST_DEFAULTS } from "#/components/people/config";
import { SavedViewsMenu } from "#/components/views/saved-views-menu";
import type { ViewState } from "#/components/views/view-state";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError } from "../../src/fake/call-operation.ts";
import { useLocalView } from "../../src/fake/lists.tsx";

/** A saved view as `view.list` returns it. */
function stored(
  id: string,
  name: string,
  spec: Record<string, unknown>,
  { shared = false, canEdit = true }: { shared?: boolean; canEdit?: boolean } = {},
) {
  return {
    id,
    name,
    object: "person",
    spec: { object: "person", filter: null, sort: null, ...spec },
    position: Number(id.replace(/\D/g, "")) || 0,
    shared,
    ownerId: canEdit ? "user-ada" : "user-sam",
    canEdit,
    createdAt: "2026-01-10T00:00:00.000Z",
    updatedAt: "2026-02-10T00:00:00.000Z",
  };
}

const COLUMNS = ["displayName", "primaryEmail", "tags", "updatedAt"];
const THREE = [
  stored("view_1", "Lapsed members", {
    type: "table",
    filter: { field: "tags", op: "eq", value: "lapsed" },
    columns: COLUMNS,
  }),
  stored(
    "view_2",
    "Trials this month",
    { type: "table", filter: { field: "tags", op: "eq", value: "trial" }, columns: COLUMNS },
    { shared: true },
  ),
  stored(
    "view_3",
    "Front desk: today's PT clients and anyone who still owes money from last week",
    { type: "table", filter: { field: "tags", op: "eq", value: "PT client" }, columns: COLUMNS },
    { shared: true, canEdit: false },
  ),
];
const THIRTY = Array.from({ length: 30 }, (_, i) =>
  stored(
    `view_${i + 1}`,
    [
      "Lapsed members",
      "Trials this month",
      "Corporate: Port Kembla Steel",
      "Students",
      "Early birds",
      "No email",
      "Coach Sam's members",
      "Coach Mei's members",
      "Joined in 2025",
      "Birthday this month",
    ][i % 10] + (i >= 10 ? ` (${Math.floor(i / 10) + 1})` : ""),
    { type: "table", columns: COLUMNS },
    { shared: i % 3 === 0, canEdit: i % 4 !== 0 },
  ),
);

/** The People page's saved views menu, over view state held in the scenario. */
function Menu({ initial, viewId }: { initial?: Partial<ViewState>; viewId?: string }) {
  const view = useLocalView(personObject, PERSON_LIST_DEFAULTS, initial, viewId);
  return (
    <div className="flex items-center gap-2 p-4">
      <h1 className="text-2xl font-semibold tracking-tight">People</h1>
      <SavedViewsMenu object="person" defaultLabel="All people" view={view} />
    </div>
  );
}

const open = [{ click: '[data-testid="views-menu"]' }];

export default definePart({
  name: "SavedViewsMenu",
  source: "apps/app/src/components/views/saved-views-menu.tsx",
  category: "Lists and views",
  scenarios: {
    "Closed, the default view": {
      render: () => <Menu />,
      answers: { "view.list": { items: THREE } },
    },
    "No saved views, open": {
      height: 280,
      render: () => (
        <Act steps={open}>
          <Menu />
        </Act>
      ),
      answers: { "view.list": { items: [] } },
    },
    "Three views, personal and shared, open": {
      note: "One is shared by Sam: Ada can apply it but not change or delete it.",
      height: 340,
      render: () => (
        <Act steps={open}>
          <Menu />
        </Act>
      ),
      answers: { "view.list": { items: THREE } },
    },
    "30 views, open": {
      height: 720,
      render: () => (
        <Act steps={open}>
          <Menu />
        </Act>
      ),
      answers: { "view.list": { items: THIRTY } },
    },
    "A saved view, edited, open": {
      note: "Lapsed members with a column added: (edited), Update, Delete and Reset.",
      height: 400,
      render: () => (
        <Act steps={open}>
          <Menu
            viewId="view_1"
            initial={{
              filter: { field: "tags", op: "eq", value: "lapsed" },
              columns: [...COLUMNS, "primaryPhone"],
            }}
          />
        </Act>
      ),
      answers: { "view.list": { items: THREE } },
    },
    "A shared view someone else owns, open": {
      height: 340,
      render: () => (
        <Act steps={open}>
          <Menu viewId="view_3" />
        </Act>
      ),
      answers: { "view.list": { items: THREE } },
    },
    "Failed to load, open": {
      note: "The read failed: the menu shows no saved views and says nothing.",
      height: 280,
      render: () => (
        <Act steps={open}>
          <Menu />
        </Act>
      ),
      answers: {
        "view.list": new OperationError("internal", "D1_ERROR: no such table: core_views"),
      },
    },
    "Save as new view": {
      height: 360,
      render: () => (
        <Act steps={[...open, { click: '[role="menuitem"]', text: "Save as new view" }]}>
          <Menu initial={{ filter: { field: "location", op: "eq", value: "Thirroul" } }} />
        </Act>
      ),
      answers: { "view.list": { items: THREE } },
    },
  },
});
