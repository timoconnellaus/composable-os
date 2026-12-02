import { useState } from "react";
import { RecordLayout } from "#/components/record/record-layout";
import { type CoreSections, useRecordTabs } from "#/components/record/record-tabs";
import {
  RecordSidePanels,
  type RecordView,
  RecordViewBody,
} from "#/components/record/record-views";
import { TaskList } from "#/components/record/tasks";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { BASE, CLASS, field, MEMBERSHIP, objectInfo, PASS } from "./_records.ts";

const BOOKING = objectInfo({
  name: "classes.booking",
  label: "Booking",
  plural: "Bookings",
  extension: "classes",
  titleField: "class",
  fields: [
    field("class", "Class", "relation", { extension: "classes", options: { to: "classes.class" } }),
    field("person", "Member", "relation", { extension: "classes", options: { to: "person" } }),
    field("status", "Status", "select", {
      extension: "classes",
      options: {
        choices: [
          { value: "booked", label: "Booked" },
          { value: "attended", label: "Attended" },
          { value: "missed", label: "Missed" },
          { value: "cancelled", label: "Cancelled" },
        ],
      },
    }),
    field("startsAt", "Starts at", "datetime", { extension: "classes" }),
    field("price", "Paid", "currency", { extension: "classes" }),
    field("photo", "Photo", "image", { extension: "classes" }),
  ],
});

const SCHEMA = { "schema.objects": { objects: [MEMBERSHIP, CLASS, PASS, BOOKING] } };

const CLASSES = ["Monday 6:30am Strength", "Wednesday 5:30pm Mobility", "Saturday open gym"];
const CLASS_IDS = ["cls-mon-strength", "cls-wed-mobility", "cls-sat-open"];
const STATUS = ["booked", "attended", "attended", "missed", "cancelled"];
const bookings = (n: number, more = false) => ({
  items: Array.from({ length: n }, (_, i) => ({
    id: `bk-${i + 1}`,
    object: "classes.booking",
    title: CLASSES[i % 3],
    values: {
      class: CLASS_IDS[i % 3],
      person: "per-jordan",
      status: STATUS[i % 5],
      startsAt: new Date(Date.UTC(2026, 2, 2 + (i % 20), 19 + (i % 3))).toISOString(),
      price: i % 4 === 0 ? 0 : 25,
      photo: i % 2 === 0 ? { media: `med-bk-${i}`, alt: "" } : null,
    },
  })),
  nextCursor: more ? "next" : null,
});

/** `record.list`: bookings when asked for bookings, classes for their names. */
const list = (page: unknown) => (input: { object: string; limit?: number }) =>
  input.object !== "classes.booking"
    ? BASE["record.list"](input)
    : input.limit === 10
      ? // "Link a booking"'s search: other members' bookings, not this person's.
        {
          items: bookings(4).items.map((b, i) => ({
            ...b,
            id: `bk-other-${i}`,
            title: `${b.title} (unclaimed)`,
          })),
          nextCursor: null,
        }
      : page;

const view = (over: Partial<RecordView> & { spec: RecordView["spec"] }): RecordView => ({
  id: "classes.bookings",
  extension: "classes",
  kind: "tab",
  label: "Bookings",
  tab: "bookings",
  order: 10,
  relation: "person",
  link: false,
  error: null,
  ...over,
});

const TABLE = view({
  spec: {
    type: "table",
    object: "classes.booking",
    filter: null,
    sort: { field: "startsAt", direction: "desc" },
    columns: ["class", "status", "startsAt", "price"],
  },
});
const LINKABLE = view({ ...TABLE, link: true, relation: "person" });
const BOARD = view({
  id: "classes.board",
  spec: {
    type: "board",
    object: "classes.booking",
    filter: null,
    groupBy: "status",
    cardFields: ["startsAt", "price"],
  },
});
const CALENDAR = view({
  id: "classes.calendar",
  spec: {
    type: "calendar",
    object: "classes.booking",
    filter: null,
    dateField: "startsAt",
    mode: "month",
    cardFields: [],
  },
});
const GALLERY = view({
  id: "classes.gallery",
  spec: {
    type: "gallery",
    object: "classes.booking",
    filter: null,
    imageField: "photo",
    cardFields: ["status"],
  },
});
const BROKEN = view({
  id: "classes.broken",
  label: "Attendance",
  spec: null,
  error: 'groupBy: classes.booking has no field "attendance"',
});

const ACCESS = {
  "access.mine": (input: { records: { object: string; ids: string[] }[] }) => ({
    operations: [],
    records: input.records.map((r) => ({
      object: r.object,
      create: true,
      change: r.ids,
      publish: [],
    })),
  }),
};

const body = (v: RecordView) => () => (
  <div className="max-w-3xl p-4">
    <RecordViewBody view={v} recordId="per-jordan" />
  </div>
);

/** A person's page, its tabs as the host groups them. */
function Tabs() {
  const core: CoreSections = {
    attention: {
      content: (
        <TaskList
          tasks={[
            {
              id: "t1",
              title: "Call about the Easter pause",
              notes: null,
              dueAt: "2026-02-27",
              status: "open",
              assigneeId: null,
              assigneeName: null,
              links: [],
            },
          ]}
          onToggle={async () => {}}
        />
      ),
      count: 1,
    },
    timeline: {
      content: <p className="text-sm text-muted-foreground">The timeline is drawn here.</p>,
    },
    inbox: null,
  };
  const { tabs, panels, isPending, resolve } = useRecordTabs("person", "per-jordan", core);
  const [tab, setTab] = useState<string | undefined>(undefined);
  return (
    <div style={{ height: 640 }}>
      <RecordLayout
        title="Jordan Lee"
        subtitle="Unlimited classes"
        tabs={tabs}
        tabsPending={isPending}
        tab={resolve(tab)}
        onTabChange={setTab}
        side={panels}
      />
    </div>
  );
}

const section = (id: string, label: string) => ({ kind: "core" as const, id, label, order: 0 });
const PAGE_TABS = {
  tabs: [TABLE],
  panels: [
    view({ ...TABLE, id: "classes.upcoming", label: "Next bookings", kind: "panel", tab: null }),
  ],
  actions: [],
  pageTabs: [
    {
      key: "overview",
      label: "Overview",
      sections: [section("attention", "Needs attention"), section("timeline", "Timeline")],
    },
    {
      key: "bookings",
      label: "Bookings",
      sections: [
        { kind: "view" as const, id: TABLE.id, label: "Bookings", order: 10, view: TABLE },
      ],
    },
    { key: "messages", label: "Messages", sections: [section("inbox", "Inbox")] },
  ],
};

export default definePart({
  name: "RecordTabs / RecordViews",
  source: "apps/app/src/components/record/record-views.tsx",
  category: "Frames and record pages",
  scenarios: {
    Table: {
      render: body(TABLE),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(8)) },
    },
    "Table: fifty, more to load": {
      render: body(TABLE),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(50, true)) },
    },
    "Table with Link": {
      render: body(LINKABLE),
      answers: { ...BASE, ...SCHEMA, ...ACCESS, "record.list": list(bookings(3)) },
    },
    "Table with Link: searching": {
      render: () => (
        <Act steps={[{ click: "button", text: "Link a booking" }]}>{body(LINKABLE)()}</Act>
      ),
      answers: { ...BASE, ...SCHEMA, ...ACCESS, "record.list": list(bookings(3)) },
      height: 480,
    },
    "Empty, with Link": {
      render: body(LINKABLE),
      answers: { ...BASE, ...SCHEMA, ...ACCESS, "record.list": list(bookings(0)) },
    },
    "Empty, no Link": {
      render: body(TABLE),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(0)) },
    },
    Loading: {
      render: body(TABLE),
      answers: { ...BASE, ...SCHEMA, "record.list": pending() },
    },
    "Failed to load": {
      render: body(TABLE),
      answers: {
        ...BASE,
        ...SCHEMA,
        "record.list": (input: { object: string }) => {
          if (input.object === "classes.booking")
            throw new OperationError("forbidden", "You don't have permission to read bookings.");
          return BASE["record.list"](input);
        },
      },
      note: 'A failed load reads as "No bookings yet".',
    },
    "A declaration that could not be read": {
      render: body(BROKEN),
      answers: { ...BASE, ...SCHEMA },
      note: "Its raw error is shown to staff.",
    },
    Board: {
      render: body(BOARD),
      answers: {
        ...BASE,
        ...SCHEMA,
        "record.list": list(bookings(12)),
        "record.groups": {
          groups: [
            { value: "booked", count: 3, sum: null },
            { value: "attended", count: 5, sum: null },
            { value: "missed", count: 2, sum: null },
            { value: "cancelled", count: 2, sum: null },
          ],
          capped: false,
        },
      },
    },
    Calendar: {
      render: body(CALENDAR),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(12)) },
    },
    Gallery: {
      render: body(GALLERY),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(8)) },
      note: "Draws nothing: the gallery's virtual list needs PageLayout's scroller, and a record page has none.",
    },
    "Side panels": {
      render: () => (
        <div className="grid max-w-sm gap-4 p-4">
          <RecordSidePanels
            recordId="per-jordan"
            panels={[
              view({
                ...TABLE,
                id: "classes.upcoming",
                label: "Next bookings",
                kind: "panel",
                tab: null,
              }),
              view({ ...GALLERY, id: "classes.photos", label: "Photos", kind: "panel", tab: null }),
            ]}
          />
        </div>
      ),
      answers: { ...BASE, ...SCHEMA, "record.list": list(bookings(4)) },
    },
    "A person's tabs": {
      render: () => <Tabs />,
      answers: {
        ...BASE,
        ...SCHEMA,
        "view.recordViews": PAGE_TABS,
        "record.list": list(bookings(5)),
      },
      height: 640,
      note: "Messages, whose only section this person may not see, is no tab.",
    },
    "A person's tabs: loading": {
      render: () => <Tabs />,
      answers: { ...BASE, ...SCHEMA, "view.recordViews": pending() },
      height: 640,
    },
    "A person's tabs: failed to load": {
      render: () => <Tabs />,
      answers: {
        ...BASE,
        ...SCHEMA,
        "view.recordViews": new OperationError("internal", "manifest of classes failed to parse"),
      },
      height: 640,
      note: "A failed load draws an empty page: no tabs and no word why.",
    },
  },
});
