// The sample data of BuilderView's frames (design/apps/gym.figcraft#152300), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// document, the side panel, the phone's session and its item sheet are drawn by hand
// (builder-parts.tsx) from the sample program (programs-sample.ts).
import { type At, type Layout, toCheckOf } from "@composable-os/pack-programs/client";
import type { ReactNode } from "react";
import { Select, SelectTrigger, SelectValue } from "../../../../blocks/ui-select/select.tsx";
import { PanelGroup } from "../../../../blocks/ui-side-panel/side-panel.tsx";
import {
  BankPicker,
  type Chosen,
  ItemPanel,
  ItemPanelContent,
  PhoneSession,
  ProgramDocument,
} from "../../../../packs/programs/blocks/programs-builder/builder-parts.tsx";
import type { BuilderViewProps } from "../../../../packs/programs/blocks/programs-builder/builder-view.tsx";
import { EMPTY, FAULTS, LAYOUT, NAMES, searchSample } from "./programs-sample.ts";

const noop = () => undefined;

function documentOf(
  options: {
    layout?: Layout;
    week?: number;
    chosen?: Chosen | null;
    checks?: boolean;
    notSaved?: boolean;
  } = {},
): ReactNode {
  const layout = options.layout ?? LAYOUT;
  return (
    <ProgramDocument
      layout={layout}
      week={options.week ?? 0}
      names={NAMES}
      faults={FAULTS}
      checks={options.checks === false ? [] : toCheckOf(layout, NAMES, FAULTS)}
      chosen={options.chosen ?? null}
      onChoose={noop}
      onCheck={noop}
      change={noop}
      useBankSearch={searchSample}
      notSaved={
        options.notSaved
          ? {
              message: "The connection dropped at 2:12 pm. The change is kept on this computer.",
              onRetry: noop,
            }
          : null
      }
    />
  );
}

const item = (week: number, session: number, block: number, i: number): At => ({
  week,
  session,
  block,
  item: i,
});

function panelOf(at: At, more: { eachSet?: boolean; level?: number } = {}): ReactNode {
  return (
    <ItemPanel
      layout={LAYOUT}
      at={at}
      names={NAMES}
      change={noop}
      useBankSearch={searchSample}
      onAddToBank={async () => null}
      onClose={noop}
      {...more}
    />
  );
}

const phoneSession = (
  <PhoneSession
    layout={LAYOUT}
    at={{ week: 0, session: 0 }}
    names={NAMES}
    faults={FAULTS}
    onShow={noop}
    onChoose={noop}
    change={noop}
  />
);

const classType = (
  <PanelGroup
    className="self-stretch"
    label="Class type"
    content={
      <Select value="bodyweight">
        <SelectTrigger className="h-8 self-stretch" size="sm">
          <SelectValue placeholder="Bodyweight">Bodyweight</SelectValue>
        </SelectTrigger>
      </Select>
    }
  />
);

const B2 = item(0, 0, 1, 1);
const places = (state: string): Partial<BuilderViewProps> => {
  const base = {
    programSession: phoneSession,
    panelGroup: classType,
    content: null,
    dropdownMenu: null,
    panel: null,
  };
  switch (state) {
    case "selected":
    case "longNames":
      return {
        ...base,
        document: documentOf({ chosen: { kind: "item", at: B2 } }),
        panel: panelOf(B2, { level: 1 }),
      };
    case "eachSet":
      return {
        ...base,
        document: documentOf({ chosen: { kind: "item", at: B2 } }),
        panel: panelOf(B2, { level: 1, eachSet: true }),
      };
    case "noSets":
      return {
        ...base,
        document: documentOf({ chosen: { kind: "item", at: item(0, 0, 2, 1) } }),
        panel: panelOf(item(0, 0, 2, 1)),
      };
    case "notInBank":
      return {
        ...base,
        document: documentOf({ chosen: { kind: "item", at: item(0, 1, 1, 2) } }),
        panel: panelOf(item(0, 1, 1, 2)),
      };
    case "unreadable":
    case "notSaved":
      return {
        ...base,
        document: documentOf({
          chosen: { kind: "item", at: item(0, 0, 0, 0) },
          notSaved: state === "notSaved",
        }),
        panel: panelOf(item(0, 0, 0, 0)),
      };
    case "phaseBegins":
      return { ...base, document: documentOf({ week: 4 }) };
    case "adding":
      return {
        ...base,
        document: documentOf(),
        dropdownMenu: (
          <div className="w-80 rounded-md border bg-popover p-0 shadow-md">
            <BankPicker
              useBankSearch={searchSample}
              label="Add an item to block A"
              query="push"
              onPick={noop}
            />
          </div>
        ),
      };
    case "nothingToCheck":
    case "published":
      return { ...base, document: documentOf({ checks: false }) };
    case "newProgram":
      return { ...base, document: documentOf({ layout: EMPTY }) };
    case "selectedPhone":
      return {
        ...base,
        document: documentOf(),
        content: (
          <ItemPanelContent
            layout={LAYOUT}
            at={item(0, 0, 0, 0)}
            names={NAMES}
            change={noop}
            useBankSearch={searchSample}
            touch
          />
        ),
      };
    default:
      return { ...base, document: documentOf() };
  }
};

const samples = {
  /** Frame 152300. */
  main: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
  },
  /** Frame 177074. */
  mainPhone: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
  },
  /** Frame 152752. */
  selected: {
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    programName: "Bodyweight, term 1",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    summary3: "Class program · Draft, saved 2:08 pm",
    summary4: "A1 · Overhead press",
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    classType: "Bodyweight",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    selected: true,
  },
  /** Frame 152978. */
  eachSet: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    eachSet: true,
  },
  /** Frame 153656. */
  noSets: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    noSets: true,
  },
  /** Frame 153882. */
  notInBank: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    notInBank: true,
  },
  /** Frame 157709. */
  phaseBegins: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "2",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "3",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "4",
            title: "Week 4",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "5",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "6",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "7",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    phaseBegins: true,
  },
  /** Frame 157935. */
  adding: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    adding: true,
  },
  /** Frame 158161. */
  rowMenu: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    rowMenu: true,
  },
  /** Frame 158387. */
  nothingToCheck: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:14 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    nothingToCheck: true,
  },
  /** Frame 162555. */
  publishCheck: {
    summary3: "8 weeks · 24 sessions · Bodyweight classes",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    publishCheck: true,
  },
  /** Frame 162781. */
  published: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Published today, 2:15 pm · not assigned",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    published: true,
  },
  /** Frame 163007. */
  assign: {
    summary3: "Sun 7 Feb, after week 8",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Published today, 2:15 pm · not assigned",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    program: "Bodyweight, term 1",
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    assign: true,
  },
  /** Frame 166044. */
  notSaved: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Not saved · last saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    notSaved: true,
  },
  /** Frame 166270. */
  unreadable: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    unreadable: true,
  },
  /** Frame 166496. */
  longNames: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1, for the early classes and Saturday",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    longNames: true,
  },
  /** Frame 165818. */
  newProgram: {
    summary3: "Class program · Draft, saved 2:08 pm",
    programName: "Bodyweight, term 1",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    summary4: "Published today, 2:15 pm",
    summary: "Class program · Tess Walker",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    weeks: "Weeks",
    week: "Week",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    classType: "Bodyweight",
    newProgram: true,
  },
  /** Frame 177076. */
  selectedPhone: {
    summary: "Draft · saved 2:08 pm",
    weeks: "Weeks",
    week: "Week",
    summary2: "Class program · Bodyweight classes · Tess Walker",
    programName: "Bodyweight, term 1",
    contentsGroups: [
      {
        id: "1",
        label: "Base",
        contentsRows: [
          {
            id: "1",
            title: "Week 1",
            level: "top",
            state: "open",
            hasDetail: false,
          },
          {
            id: "2",
            detail: "Monday",
            title: "Push and planche",
            level: "inner",
            state: "current",
            hasDetail: true,
          },
          {
            id: "3",
            detail: "Wednesday",
            title: "Pull and handstand",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "4",
            detail: "Friday",
            title: "Legs and core",
            level: "inner",
            state: "rest",
            hasDetail: true,
          },
          {
            id: "5",
            title: "Week 2",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "6",
            title: "Week 3",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "2",
        label: "Ease off",
        contentsRows: [
          {
            id: "7",
            title: "Week 4",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "3",
        label: "Build",
        contentsRows: [
          {
            id: "8",
            title: "Week 5",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
          {
            id: "9",
            title: "Week 6",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "4",
        label: "Peak",
        contentsRows: [
          {
            id: "10",
            title: "Week 7",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
      {
        id: "5",
        label: "Test",
        contentsRows: [
          {
            id: "11",
            title: "Week 8",
            level: "top",
            state: "rest",
            hasDetail: false,
          },
        ],
      },
    ],
    value2: "2026-12-14",
    label6: "Week 1 starts",
    outlineSubRows: [
      {
        id: "1",
        facts: "Mon and Tue classes",
        label: "Mon",
        name: "Push and planche",
      },
      {
        id: "2",
        facts: "Wed and Thu classes",
        label: "Wed",
        name: "Pull and handstand",
      },
      {
        id: "3",
        facts: "Fri and Sat classes",
        label: "Fri",
        name: "Legs and core",
      },
    ],
    summary3: "Class program · Draft, saved 2:08 pm",
    summary4: "A1 · Overhead press",
    program: "Bodyweight, term 1",
    toCheckItems: [
      {
        id: "1",
        action: "Shows with no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Shows as a note, with no exercise page",
        where: "Week 1, Wed B3",
      },
    ],
    value: 2,
    classType: "Bodyweight",
    phones: [
      {
        id: "1",
        action: "Add sets",
        problem: "Pike compression lift has no sets",
        where: "Week 1, Mon C2",
      },
      {
        id: "2",
        action: "Choose an exercise",
        problem: "“Ring support turn out” is not in the exercise bank",
        where: "Week 1, Wed B3",
      },
    ],
    selected: true,
  },
} satisfies Record<string, Partial<BuilderViewProps>>;

export const fixture = Object.fromEntries(
  Object.entries(samples).map(([state, props]) => [state, { ...props, ...places(state) }]),
) as Record<keyof typeof samples, Partial<BuilderViewProps>>;
