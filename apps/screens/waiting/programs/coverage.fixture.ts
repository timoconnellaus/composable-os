// The sample data of CoverageView's frames (design/apps/gym.figcraft#170230), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CoverageViewProps } from "./coverage.tsx";

export const fixture = {
  /** Frame 170230. */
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
      label: "Intended",
      values: [1, 0.33, 0.67, 0.33, 0.67, 0.33, 1, 0.67, 0.33],
    },
    radarChartCurrent: {
      label: "All programs",
      values: [1.1, 0.12, 0.37, 0.21, 0.12, 0.02, 0.75, 0.83, 0.46],
    },
    radarChartAxes2: ["Push", "Pull", "Legs", "Core", "Full body"],
    radarChartIntended2: { label: "Intended", values: [1, 1, 1, 0.67, 0.33] },
    radarChartCurrent2: { label: "All programs", values: [0.63, 0.6, 1.1, 0.6, 0.37] },
    note: "Share of sets in the 4 running programs",
    note2: "Share of sets in the 4 running programs",
    facts: "3% of sets, intended some",
    facts2: "No sets, intended light",
    facts3: "19% of sets, intended main",
    facts4: "18% of sets, intended main",
    note3: "Share of sets in the 4 running programs",
    label: "Handstands, term 4",
    name: "Hips and shoulders",
    label2: "Lower strength, 12 weeks",
    label3: "Lower strength, 8 weeks",
    bars: [
      {
        id: "1",
      },
    ],
    value: "10%",
    bars2: [
      {
        id: "1",
      },
    ],
    value2: "55%",
    bars3: [
      {
        id: "1",
      },
    ],
    value3: "60%",
    bars4: [
      {
        id: "1",
      },
    ],
    value4: "31%",
    value5: "Main",
    value11: "Some",
    barCells: [
      {
        id: "1",
        value: "10%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "60%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "5%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "5%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "20%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    bars10: [
      {
        id: "1",
      },
    ],
    value12: "55%",
    bars11: [
      {
        id: "1",
      },
    ],
    value13: "10%",
    bars12: [
      {
        id: "1",
      },
    ],
    value14: "5%",
    bars13: [
      {
        id: "1",
      },
    ],
    value15: "18%",
    value16: "Main",
    value22: "Light",
    barCells2: [
      {
        id: "1",
        value: "15%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "20%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "5%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "5%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "11%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    bars19: [
      {
        id: "1",
      },
    ],
    value23: "5%",
    bars20: [
      {
        id: "1",
      },
    ],
    value24: "15%",
    bars21: [
      {
        id: "1",
      },
    ],
    value25: "15%",
    bars22: [
      {
        id: "1",
      },
    ],
    value26: "9%",
    value27: "Some",
    value33: "Light",
    barCells3: [
      {
        id: "1",
        value: "5%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "5%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "5%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "5%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "5%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    bars28: [
      {
        id: "1",
      },
    ],
    value34: "5%",
    bars29: [
      {
        id: "1",
      },
    ],
    value35: "5%",
    bars30: [
      {
        id: "1",
      },
    ],
    value36: "3%",
    value37: "Light",
    bars31: [
      {
        id: "1",
      },
    ],
    value38: "5%",
    bars32: [
      {
        id: "1",
      },
    ],
    value39: "5%",
    bars33: [
      {
        id: "1",
      },
    ],
    value40: "3%",
    value41: "Some",
    bars34: [
      {
        id: "1",
      },
    ],
    value42: "5%",
    bars35: [
      {
        id: "1",
      },
    ],
    value43: "1%",
    value44: "None",
    value45: "0%",
    value46: "Light",
    note4: "Share of sets in the 4 running programs",
    label4: "Handstands, term 4",
    name2: "Hips and shoulders",
    label5: "Lower strength, 12 weeks",
    label6: "Lower strength, 8 weeks",
    value52: "Main",
    barCells4: [
      {
        id: "1",
        value: "10%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "35%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "45%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "45%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "34%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    value58: "Main",
    barCells5: [
      {
        id: "1",
        value: "35%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "10%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "15%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "15%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "19%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    value64: "Main",
    barCells6: [
      {
        id: "1",
        value: "20%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "10%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "20%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "20%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "18%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    value70: "Some",
    barCells7: [
      {
        id: "1",
        value: "30%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "25%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "10%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "10%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "18%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    value76: "Light",
    barCells8: [
      {
        id: "1",
        value: "5%",
        bars: [
          {
            id: "1",
            tone: "main",
          },
        ],
      },
      {
        id: "2",
        value: "20%",
        bars: [
          {
            id: "2",
            tone: "main",
          },
        ],
      },
      {
        id: "3",
        value: "10%",
        bars: [
          {
            id: "3",
            tone: "main",
          },
        ],
      },
      {
        id: "4",
        value: "10%",
        bars: [
          {
            id: "4",
            tone: "main",
          },
        ],
      },
      {
        id: "5",
        value: "11%",
        bars: [
          {
            id: "5",
            tone: "strong",
          },
        ],
      },
    ],
    facts5: "38 members have a goal",
    note5: "2 classes a week, 24 places. Full in 5 of the last 6 weeks.",
    facts6: "11 members have a goal",
    facts7: "96 members have a goal",
    note6: "9 classes a week, 108 places. 71% taken.",
    facts8: "71 members have a goal",
    note7: "4 classes a week, 40 places. 85% taken.",
    facts12: "4 of 7",
    note11: "Week 4 of 6. Pancake 6 cm closer on average. 3 with no change.",
    name3: "Hips and shoulders",
    outlineRows: [
      {
        id: "1",
        facts: "6 of 8",
        note: "Week 6 of 8. 6 moved up a step. Freestanding hold: 6 held 5 s, from 4.",
        title: "Handstands, term 4",
      },
      {
        id: "2",
        facts: "2 of 3",
        note: "Week 6 of 8. Back squat, best set of 5, up 4 kg on average.",
        title: "Lower strength, 8 weeks",
      },
      {
        id: "3",
        facts: "1 of 1",
        note: "Week 6 of 12. Back squat, best set of 5, up 12.5 kg.",
        title: "Lower strength, 12 weeks",
      },
    ],
  },
} satisfies Record<string, Partial<CoverageViewProps>>;
