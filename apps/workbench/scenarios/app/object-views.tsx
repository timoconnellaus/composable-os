import type { ObjectViewType } from "@composable-os/core/client";
import { useMemo } from "react";
import { PageLayout } from "#/components/layout/page-layout";
import { ObjectViewBody, scrollFor, ViewTypeSwitcher } from "#/components/views/object-views";
import type { LayoutConfig, ViewDefaults } from "#/components/views/view-state";
import { type ObjectInfo, toObjectDefinition } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { PageBox, useLocalView } from "../../src/fake/lists.tsx";
import {
  classInfo,
  dealInfo,
  extField,
  makeClasses,
  makeDeals,
  objectInfo,
  recordGroups,
  recordList,
  SETTINGS,
  USER_LIST,
} from "./_lists.ts";

/**
 * A list page's switcher and body, as the People and extension list pages draw them: the
 * switcher in the toolbar, the board, calendar or gallery in the body (a table is the page's own
 * DataTable, drawn as its own part).
 */
function ListPage({
  info,
  type = "table",
  layout = {},
}: {
  info: ObjectInfo;
  type?: ObjectViewType;
  layout?: LayoutConfig;
}) {
  const definition = useMemo(() => toObjectDefinition(info), [info]);
  const defaults: ViewDefaults = useMemo(
    () => ({
      sort: definition.defaultSort,
      columns: info.fields
        .filter((f) => f.extension)
        .map((f) => f.name)
        .slice(0, 5),
    }),
    [definition, info],
  );
  const view = useLocalView(definition, defaults, { type, layout });
  const current = view.state.type;
  return (
    <PageBox height={640}>
      <PageLayout
        title={info.plural ?? info.label}
        width="fluid"
        scroll={scrollFor(current)}
        toolbar={
          <>
            <div className="flex-1" />
            <ViewTypeSwitcher info={info} view={view} />
          </>
        }
      >
        {current === "table" ? (
          <p className="p-6 text-sm text-muted-foreground">The list's table is drawn here.</p>
        ) : (
          <ObjectViewBody info={info} view={view} />
        )}
      </PageLayout>
    </PageBox>
  );
}

const CLASSES = makeClasses({ perDay: 2, photos: "urls" });
const DEALS = makeDeals(30);
const classAnswers = {
  "settings.get": SETTINGS,
  "user.list": USER_LIST,
  "record.list": recordList(CLASSES),
  "record.groups": recordGroups(CLASSES),
};
const dealAnswers = {
  "settings.get": SETTINGS,
  "user.list": USER_LIST,
  "record.list": recordList(DEALS),
  "record.groups": recordGroups(DEALS),
};
const BOARD: LayoutConfig = { groupBy: "status", cardFields: ["startsAt", "coach", "room"] };

/** An object that declares no board, calendar or gallery: a table only. */
const NOTES = objectInfo({
  name: "crm.note",
  label: "Note",
  plural: "Notes",
  extension: "crm",
  fields: [
    extField("crm", "title", "Title", "text", "text"),
    extField("crm", "body", "Body", "longText", "text"),
  ],
});

export default definePart({
  name: "ObjectViews",
  source: "apps/app/src/components/views/object-views.tsx",
  category: "Lists and views",
  scenarios: {
    "Table, all four types offered": {
      note: "Classes declare a board (status), a calendar (start) and a gallery (photo).",
      render: () => <ListPage info={classInfo} />,
      answers: classAnswers,
    },
    Board: {
      render: () => <ListPage info={classInfo} type="board" layout={BOARD} />,
      answers: classAnswers,
    },
    Calendar: {
      render: () => (
        <ListPage
          info={classInfo}
          type="calendar"
          layout={{ dateField: "startsAt", mode: "month", cardFields: ["coach"] }}
        />
      ),
      answers: classAnswers,
    },
    Gallery: {
      render: () => (
        <ListPage
          info={classInfo}
          type="gallery"
          layout={{ imageField: "photo", cardFields: ["startsAt", "coach", "room"] }}
        />
      ),
      answers: classAnswers,
    },
    "Deals: table, board and calendar only": {
      render: () => <ListPage info={dealInfo} />,
      answers: dealAnswers,
    },
    "Table only: no switcher": {
      note: "Notes declare no other layout, so nothing is offered.",
      render: () => <ListPage info={NOTES} />,
    },
    "A gallery asked of an object that has none": {
      note: "A saved view or link asked for a gallery of deals: shown as a table, with a line saying so.",
      render: () => <ListPage info={dealInfo} type="gallery" layout={{ cardFields: ["amount"] }} />,
      answers: dealAnswers,
    },
    "Board grouped by a field it can't group by": {
      note: "The group by is put right (the first field the object declares).",
      render: () => (
        <ListPage
          info={dealInfo}
          type="board"
          layout={{ groupBy: "contact", cardFields: ["amount"] }}
        />
      ),
      answers: dealAnswers,
    },
    "Board settings open": {
      note: "Group by, Sum and a wall of checkboxes for the card fields.",
      height: 640,
      render: () => (
        <Act steps={[{ click: '[data-testid="view-settings"]' }]}>
          <ListPage
            info={dealInfo}
            type="board"
            layout={{ groupBy: "stage", cardFields: ["amount", "closeDate"] }}
          />
        </Act>
      ),
      answers: dealAnswers,
    },
    "Gallery settings open": {
      height: 640,
      render: () => (
        <Act steps={[{ click: '[data-testid="view-settings"]' }]}>
          <ListPage
            info={classInfo}
            type="gallery"
            layout={{ imageField: "photo", cardFields: ["startsAt", "coach"] }}
          />
        </Act>
      ),
      answers: classAnswers,
    },
  },
});
