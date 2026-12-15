// The sample data of BuilderView's frames (design/apps/gym.figcraft#326609), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// session is drawn by hand (builder-parts.tsx's ProgramDocument) from the sample program
// (programs-sample.ts). The menus and copy panels the design draws open from the session's own
// buttons, so their frames show the session closed (design/frames-checks.json says why). The
// design's planche progression with its class counts waits for stage 93: the sample has none.
import type { Layout } from "@composable-os/pack-programs/client";
import type { ReactNode } from "react";
import { Select, SelectTrigger, SelectValue } from "../../../../blocks/ui-select/select.tsx";
import { PanelGroup } from "../../../../blocks/ui-side-panel/side-panel.tsx";
import { ProgramDocument } from "../../../../packs/programs/blocks/programs-builder/builder-parts.tsx";
import type { BuilderViewProps } from "../../../../packs/programs/blocks/programs-builder/builder-view.tsx";
import { LibraryPanel } from "../../waiting/programs/library-panel.tsx";
import { EMPTY, FAULTS, LAYOUT, NAMES, searchSample } from "./programs-sample.ts";
import {
  ONLINE_LAYOUT,
  ONLINE_ON_PLANCHE,
  PEOPLE_NAMES,
  PERSON_LAYOUT,
  PROGRESSIONS,
  SAM_ON_PLANCHE,
  SAM_STANDING,
} from "./programs-sample-people.ts";

const noop = () => undefined;

function sessionOf(options: { layout?: Layout; notSaved?: boolean } = {}): ReactNode {
  return (
    <ProgramDocument
      layout={options.layout ?? LAYOUT}
      at={{ week: 0, session: 0 }}
      names={NAMES}
      faults={FAULTS}
      change={noop}
      useBankSearch={searchSample}
      onAddToBank={async () => null}
      onShow={noop}
      audience={{ kind: "class", name: "Bodyweight" }}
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

/** Frame 331547: Sam Lee's program, where he stands beside each exercise. */
const personSession = (
  <ProgramDocument
    layout={PERSON_LAYOUT}
    at={{ week: 0, session: 0 }}
    names={PEOPLE_NAMES}
    faults={new Map()}
    change={noop}
    useBankSearch={searchSample}
    onAddToBank={async () => null}
    onShow={noop}
    audience={{
      kind: "person",
      id: "per_sam",
      name: "Sam Lee",
      goal: "straddle planche by June",
      standing: SAM_STANDING,
    }}
    progressions={PROGRESSIONS}
    useLevelCounts={() => SAM_ON_PLANCHE}
    notSaved={null}
  />
);

/** Frame 333628: an online program, how many are at each level. */
const onlineSession = (
  <ProgramDocument
    layout={ONLINE_LAYOUT}
    at={{ week: 0, session: 0 }}
    names={PEOPLE_NAMES}
    faults={new Map()}
    change={noop}
    useBankSearch={searchSample}
    onAddToBank={async () => null}
    onShow={noop}
    audience={{ kind: "online", people: 208 }}
    progressions={PROGRESSIONS}
    useLevelCounts={() => ONLINE_ON_PLANCHE}
    notSaved={null}
  />
);

/** Frame 329648 (345313 a phone): the library, searched for "planche". */
const library = (
  <LibraryPanel
    query="planche"
    filter="all"
    filters={[
      { value: "progressions", label: "Progressions" },
      { value: "exercises", label: "Exercises" },
      { value: "skill", label: "Skill" },
    ]}
    progressions={[
      {
        id: "planche",
        name: "Planche",
        meta: "5 levels · Skill · Push",
        levels: "Tuck › Adv. tuck › Straddle › Half lay › Full",
      },
      {
        id: "planche-push-up",
        name: "Planche push-up",
        meta: "4 levels · Strength · Push",
        levels: "Pseudo › Tuck › Straddle › Full",
      },
    ]}
    exercises={[
      { id: "tuck", name: "Tuck planche", detail: "Level 1 of Planche" },
      { id: "lean", name: "Planche lean", detail: "Skill · Push" },
      { id: "ppp", name: "Pseudo planche push-up", detail: "Level 1 of Planche push-up" },
    ]}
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

/** Frame 326609: what every frame shares. */
const main = {
  week2: "Week 1 · Base",
  summary: "Draft · saved 2:08 pm",
  weeks: "Weeks",
  week: "Week",
  count: 2,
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
  summary3: "Class program · Draft · saved 2:08 pm",
  summary4: "Published today, 2:15 pm",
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
} satisfies Partial<BuilderViewProps>;

/** Frame 331547: one person's program. It has nothing to check, so no count. */
const person = {
  ...main,
  programName: "Sam, January to March",
  summary2: "One person · Sam Lee · Tess Walker",
  summary3: "One person · Draft · saved 2:08 pm",
  nothingToCheck: true,
  // Nothing to check: the phone's header shows no count either.
  countToCheckPress: { className: "hidden" },
} satisfies Partial<BuilderViewProps>;

const weeksOf = (phases: [string, number[]][]) =>
  phases.map(([label, weeks], g) => ({
    id: String(g + 1),
    label,
    contentsRows: weeks.map((n) => ({
      id: String(n),
      title: `Week ${n}`,
      level: "top",
      state: n === 1 ? ("open" as const) : ("rest" as const),
      hasDetail: false,
    })),
  }));

/** Frame 333628: an online program, six weeks in three phases. */
const online = {
  ...main,
  programName: "Planche from zero",
  summary2: "Online program · 208 people · Tess Walker",
  summary3: "Online program · Draft · saved 2:08 pm",
  countToCheckPress: { className: "hidden" },
  week2: "Week 1 · Learn",
  contentsGroups: weeksOf([
    ["Learn", [1, 2]],
    ["Build", [3, 4, 5]],
    ["Test", [6]],
  ]),
  nothingToCheck: true,
} satisfies Partial<BuilderViewProps>;

const samples = {
  /** Frame 326609 (342893 dark). */
  main,
  /** Frame 335383 (344533 dark). */
  mainPhone: main,
  /** Frame 328355: the exercise being added, from the block's Exercise. */
  adding: main,
  /** Frame 264461: the row's menu. */
  rowMenu: main,
  /** Frame 257074: the session's menu. */
  sessionMenu: main,
  /** Frame 244723: copy an exercise to later weeks. */
  copyToWeeks: main,
  /** Frame 255310: copy a session. */
  copySession: main,
  /** Frame 256192: copy a week. */
  copyWeek: main,
  /** Frame 259477. */
  toCheck: { ...main, toCheck: true },
  /** Frame 260353. */
  nothingToCheck: { ...main, summary: "Draft · saved 2:14 pm", nothingToCheck: true },
  /** Frame 261179. */
  publishCheck: {
    ...main,
    summary3: "8 weeks · 24 sessions · Bodyweight classes",
    publishCheck: true,
  },
  /** Frame 262000. */
  published: { ...main, summary: "Published today, 2:15 pm · not assigned", published: true },
  /** Frame 262826. */
  assign: {
    ...main,
    summary: "Published today, 2:15 pm · not assigned",
    summary3: "Sun 7 Feb, after week 8",
    assign: true,
  },
  /** Frame 263640. */
  notSaved: { ...main, summary: "Not saved · last saved 2:08 pm", notSaved: true },
  /** Frame 165818. */
  newProgram: { ...main, summary: "Class program · Tess Walker", newProgram: true },
  /** Frame 329648: the library beside the session. */
  library: { ...main, count: 1 },
  /** Frame 345313: the library as a sheet over the session. */
  libraryPhone: { ...main, count: 1 },
  /** Frame 331547 (343836 dark). */
  person,
  /** Frame 337896 (354262 dark). */
  personPhone: person,
  /** Frame 333628. */
  online,
  /** Frame 339950. */
  onlinePhone: online,
} satisfies Record<string, Partial<BuilderViewProps>>;

function placesOf(state: string): Partial<BuilderViewProps> {
  const session = state.startsWith("person")
    ? personSession
    : state.startsWith("online")
      ? onlineSession
      : sessionOf({
          ...(state === "newProgram" ? { layout: EMPTY } : {}),
          notSaved: state === "notSaved",
        });
  const phone = state.endsWith("Phone");
  return {
    document: phone ? null : session,
    programSession: phone ? session : null,
    panel: state.startsWith("library") ? library : null,
    dropdownMenu: null,
    panelGroup: classType,
  };
}

export const fixture = Object.fromEntries(
  Object.entries(samples).map(([state, props]) => [state, { ...props, ...placesOf(state) }]),
) as Record<keyof typeof samples, Partial<BuilderViewProps>>;
