// The sample data of BuilderView's frames (design/apps/gym.figcraft#241905), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json). The
// session is drawn by hand (builder-parts.tsx's ProgramDocument) from the sample program
// (programs-sample.ts). The menus and copy panels the design draws open from the session's own
// buttons, so their frames show the session closed (design/frames-checks.json says why).
import type { Layout } from "@composable-os/pack-programs/client";
import type { ReactNode } from "react";
import { Select, SelectTrigger, SelectValue } from "../../../../blocks/ui-select/select.tsx";
import { PanelGroup } from "../../../../blocks/ui-side-panel/side-panel.tsx";
import { ProgramDocument } from "../../../../packs/programs/blocks/programs-builder/builder-parts.tsx";
import type { BuilderViewProps } from "../../../../packs/programs/blocks/programs-builder/builder-view.tsx";
import { EMPTY, FAULTS, LAYOUT, NAMES, searchSample } from "./programs-sample.ts";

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

/** Frame 241905: what every frame shares. */
const main = {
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

const samples = {
  /** Frame 241905 (266176 at 1440, 268836 dark). */
  main,
  /** Frame 242544 (268195 at 320, 270236 dark). */
  mainPhone: main,
  /** Frame 243898: the exercise being added, from the block's Exercise. */
  adding: main,
  /** Frame 264461: the card's menu. */
  rowMenu: main,
  /** Frame 257074: the session's menu. */
  sessionMenu: main,
  /** Frame 244723: copy an exercise to later weeks. */
  copyToWeeks: main,
  /** Frame 255310: copy a session. */
  copySession: main,
  /** Frame 256192: copy a week. */
  copyWeek: main,
  /** Frame 265355. */
  longNames: main,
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
} satisfies Record<string, Partial<BuilderViewProps>>;

function placesOf(state: string): Partial<BuilderViewProps> {
  const session = sessionOf({
    ...(state === "newProgram" ? { layout: EMPTY } : {}),
    notSaved: state === "notSaved",
  });
  const phone = state.endsWith("Phone");
  return {
    document: phone ? null : session,
    programSession: phone ? session : null,
    panel: null,
    dropdownMenu: null,
    panelGroup: classType,
  };
}

export const fixture = Object.fromEntries(
  Object.entries(samples).map(([state, props]) => [state, { ...props, ...placesOf(state) }]),
) as Record<keyof typeof samples, Partial<BuilderViewProps>>;
