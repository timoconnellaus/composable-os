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
    bars4: [
      {
        id: "1",
      },
    ],
    value3: "20%",
    bars5: [
      {
        id: "1",
      },
    ],
    value4: "55%",
    bars6: [
      {
        id: "1",
      },
    ],
    value5: "5%",
    bars7: [
      {
        id: "1",
      },
    ],
    bars8: [
      {
        id: "1",
      },
    ],
    value6: "5%",
    bars9: [
      {
        id: "1",
      },
    ],
    value7: "10%",
    bars10: [
      {
        id: "1",
      },
    ],
    value8: "60%",
    bars11: [
      {
        id: "1",
      },
    ],
    bars12: [
      {
        id: "1",
      },
    ],
    value9: "10%",
    bars13: [
      {
        id: "1",
      },
    ],
    value10: "5%",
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
    value11: "10%",
    bars16: [
      {
        id: "1",
      },
    ],
    value12: "5%",
    bars17: [
      {
        id: "1",
      },
    ],
    bars18: [
      {
        id: "1",
      },
    ],
    value13: "5%",
    bars19: [
      {
        id: "1",
      },
    ],
    value14: "10%",
    bars20: [
      {
        id: "1",
      },
    ],
    value15: "25%",
    bars21: [
      {
        id: "1",
      },
    ],
    barCells: [
      {
        id: "1",
        value: "–",
        bars: [],
      },
      {
        id: "2",
        value: "–",
        bars: [],
      },
      {
        id: "3",
        value: "–",
        bars: [],
      },
      {
        id: "4",
        value: "11",
        bars: [
          {
            id: "1",
          },
        ],
      },
    ],
    barCells2: [
      {
        id: "1",
        value: "–",
        bars: [],
      },
      {
        id: "2",
        value: "–",
        bars: [],
      },
      {
        id: "3",
        value: "–",
        bars: [],
      },
      {
        id: "4",
        value: "6",
        bars: [
          {
            id: "1",
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<CoachesViewProps>>;
