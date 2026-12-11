// The sample data of TeamSettingsView's frames (design/apps/trade.figcraft#318146), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TeamSettingsViewProps } from "../../../../packs/rostering/blocks/rostering-settings/settings-view.tsx";

export const fixture = {
  /** Frame 318146. */
  main: {
    value: "1 hour",
    value2: "14 days",
    value3: "8 weeks",
    checked: true,
    value4: "5 min",
    value5: "14 days",
    value6: "4 hours",
    value7: "a week",
    value8: "2026-12-07",
    value9: "2026-11-02",
    workRows: [
      {
        id: "1",
        fact1: "8 h 30 min",
        fact2: "5 checks",
        fact3: "Mon to Thu, 7:30 am",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
        divider: false,
      },
      {
        id: "2",
        fact1: "8 h 30 min",
        fact2: "No checklist",
        fact3: "Mon to Fri, 8 am",
        line: "Unit 4, 14 Sydenham Road, Marrickville",
        title: "Office",
        divider: true,
      },
      {
        id: "3",
        fact1: "24 h",
        fact2: "No checklist",
        fact3: "One-off shifts",
        line: "From home",
        title: "On call",
        divider: true,
      },
    ],
    count: 3,
  },
  /** Frame 318633. */
  mainPhone: {
    value: "1 hour",
    value2: "14 days",
    value3: "8 weeks",
    checked: true,
    value4: "5 min",
    value5: "14 days",
    value6: "4 hours",
    value7: "a week",
    value8: "2026-12-07",
    value9: "2026-11-02",
    workRows: [
      {
        id: "1",
        fact1: "8 h 30 min",
        fact2: "5 checks",
        fact3: "Mon to Thu, 7:30 am",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
        divider: false,
      },
      {
        id: "2",
        fact1: "8 h 30 min",
        fact2: "No checklist",
        fact3: "Mon to Fri, 8 am",
        line: "Unit 4, 14 Sydenham Road, Marrickville",
        title: "Office",
        divider: true,
      },
      {
        id: "3",
        fact1: "24 h",
        fact2: "No checklist",
        fact3: "One-off shifts",
        line: "From home",
        title: "On call",
        divider: true,
      },
    ],
    count: 3,
  },
} satisfies Record<string, Partial<TeamSettingsViewProps>>;
