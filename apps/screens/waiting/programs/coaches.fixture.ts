// The sample data of CoachesView's frames (design/apps/gym.figcraft#171360), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CoachesViewProps } from "./coaches.tsx";

export const fixture = {
  /** Frame 171360. */
  main: {
    radarChartAxes: [
      "Strength",
      "Power",
      "Muscle",
      "Muscular endurance",
      "Conditioning",
      "Aerobic endurance",
      "Skill",
      "Mobility",
      "Stability and balance",
    ],
    radarChartIntended: {
      label: "Members goals",
      values: [1, 0.06, 0.33, 0.02, 0.24, 0.12, 0.76, 0.39, 0.12],
    },
    radarChartCurrent: {
      label: "Coaching",
      values: [0.85, 0.02, 0.18, 0.02, 0.18, 0.02, 0.97, 0.48, 0.36],
    },
    radarChartAxes2: [
      "Strength",
      "Power",
      "Muscle",
      "Muscular endurance",
      "Conditioning",
      "Aerobic endurance",
      "Skill",
      "Mobility",
      "Stability and balance",
    ],
    radarChartCurrent2: { label: "Covers", values: [1, 0.02, 0.2, 0.02, 0.2, 0.02, 0.4, 0.1, 0.1] },
    radarChartAxes3: [
      "Strength",
      "Power",
      "Muscle",
      "Muscular endurance",
      "Conditioning",
      "Aerobic endurance",
      "Skill",
      "Mobility",
      "Stability and balance",
    ],
    radarChartCurrent3: {
      label: "Covers",
      values: [0.3, 0.02, 0.1, 0.02, 0.1, 0.02, 1.1, 0.2, 0.2],
    },
    radarChartAxes4: [
      "Strength",
      "Power",
      "Muscle",
      "Muscular endurance",
      "Conditioning",
      "Aerobic endurance",
      "Skill",
      "Mobility",
      "Stability and balance",
    ],
    radarChartCurrent4: {
      label: "Covers",
      values: [0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0.1, 1.1, 0.5],
    },
    label: "Tess Walker",
    legendKeys: [
      {
        id: "1",
      },
    ],
    label2: "Kai Mercer",
    legendKeys2: [
      {
        id: "1",
      },
    ],
    label3: "Rosa Delgado",
    summary: "Mobility, stability and balance",
    legendKeys3: [
      {
        id: "1",
      },
    ],
    facts: "11 members have a goal",
    facts2: "38 members have a goal",
    note: "Rosa programs most of it, 2 classes a week. Tess and Kai hold a little inside other work.",
    facts3: "71 members have a goal",
    note2: "Kai and Tess cover it.",
    facts4: "Hire, or train a coach",
    facts5: "Develop Kai Mercer",
    note3: "Kai Mercer already programs 10% Mobility. A second coach ends the cover risk.",
    facts6: "Develop Tess Walker",
    note4:
      "6 members have a goal and nobody programs it. Tess Walker’s strength work is the nearest.",
    label4: "Tess Walker",
    label5: "Kai Mercer",
    label6: "Rosa Delgado",
    bars: [
      {
        id: "1",
      },
    ],
    value: "50%",
    bars2: [
      {
        id: "1",
      },
    ],
    value2: "15%",
    bars3: [
      {
        id: "1",
      },
    ],
    value3: "96",
    bars12: [
      {
        id: "1",
      },
    ],
    bars13: [
      {
        id: "1",
      },
    ],
    bars14: [
      {
        id: "1",
      },
    ],
    bars15: [
      {
        id: "1",
      },
    ],
    bars16: [
      {
        id: "1",
      },
    ],
    value12: "10%",
    bars17: [
      {
        id: "1",
      },
    ],
    value13: "5%",
    value14: "31",
    value15: "10%",
    barCells: [
      { id: "1", value: "20%", bars: [{ id: "1", tone: "main" }] },
      { id: "2", value: "55%", bars: [{ id: "2", tone: "main" }] },
      { id: "3", value: "5%", bars: [{ id: "3", tone: "main" }] },
      { id: "4", value: "71", bars: [{ id: "4", tone: "strong" }] },
    ],
    barCells2: [
      { id: "1", value: "5%", bars: [{ id: "1", tone: "main" }] },
      { id: "2", value: "10%", bars: [{ id: "2", tone: "main" }] },
      { id: "3", value: "60%", bars: [{ id: "3", tone: "main" }] },
      { id: "4", value: "38", bars: [{ id: "4", tone: "strong" }] },
    ],
    value16: "5%",
    value17: "22",
    barCells3: [
      { id: "1", value: "5%", bars: [{ id: "1", tone: "main" }] },
      { id: "2", value: "10%", bars: [{ id: "2", tone: "main" }] },
      { id: "3", value: "25%", bars: [{ id: "3", tone: "main" }] },
      { id: "4", value: "12", bars: [{ id: "4", tone: "strong" }] },
    ],
    bars22: [{ id: "1" }],
    value22: "11",
    bars23: [{ id: "1" }],
    value23: "6",
  },
} satisfies Record<string, Partial<CoachesViewProps>>;
