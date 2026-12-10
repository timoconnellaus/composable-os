// The sample data of TrainingProfileView's frames (design/apps/gym.figcraft#184435), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TrainingProfileViewProps } from "./training-profile.tsx";

export const fixture = {
  /** Frame 184435. */
  main: {
    summary: "The Athlete · member since Mon 3 Aug · coach Tess Walker",
    personName: "Nina Kowalski",
    facts: "No progress in 6 weeks",
    note: "Set by Nina, Mon 2 Nov. Hands 20 cm from the floor since Mon 26 Oct.",
    name: "Pancake, chest to the floor",
    facts2: "Heel pulls since Tue 17 Nov",
    note2: "Set with Tess, Mon 12 Oct.",
    tagLabel: "Progression",
    title: "Freestanding handstand, 30 s",
    steps: [
      {
        id: "1",
        name: "Chest to wall",
        state: "done",
        number: "1",
      },
      {
        id: "2",
        name: "Heel pulls",
        state: "current",
        number: "2",
      },
      {
        id: "3",
        name: "Kick-up",
        state: "planned",
        number: "3",
      },
      {
        id: "4",
        name: "Freestanding",
        state: "planned",
        number: "4",
      },
    ],
    facts3: "67.5 kg of 80 kg",
    note3: "Set with Tess, Mon 12 Oct.",
    title2: "Back squat, 80 kg for 5",
    measure: "Best set of 5",
    name6: "Nina",
    note4: "Against what Nina's goals need · short on Skill and Mobility",
    count: 8,
    count2: 8,
    name7: "Nina",
    bars: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value: "46%",
    bars2: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value2: "22%",
    bars3: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value3: "12%",
    bars4: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value4: "8%",
    bars5: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value5: "6%",
    bars6: [
      {
        id: "1",
        tone: "main",
      },
      {
        id: "2",
        tone: "quiet",
      },
    ],
    value6: "6%",
    outlineRows: [
      {
        id: "1",
        facts: "Week 6 · Mon, Wed, Fri · Tess Walker",
        title: "Lower strength, 12 weeks",
      },
      {
        id: "2",
        facts: "Week 6 · Tue 5:30 pm · Kai Mercer",
        title: "Handstands, term 4",
      },
    ],
    name8: "Nina",
    facts6: "Not booked",
    note5: "Mobility, Thu 6:30 pm with Rosa Delgado. For Pancake, chest to the floor.",
    name9: "Hips and shoulders",
    outlineRows2: [
      {
        id: "1",
        facts: "In it, Tue 5:30 pm",
        note: "For Freestanding handstand, 30 s.",
        title: "Handstands, term 4",
      },
      {
        id: "2",
        facts: "In it, Mon, Wed, Fri",
        note: "For Back squat, 80 kg for 5.",
        title: "Lower strength, 12 weeks",
      },
    ],
    outlineRows3: [
      {
        id: "1",
        facts: "2026-11-17",
        note: "Chest to wall to Heel pulls. Nina moved herself up.",
        name: "Handstand line",
      },
      {
        id: "2",
        facts: "2026-11-02",
        note: "Level 1 to Level 2. Moved up by Tess Walker.",
        name: "Dip",
      },
      {
        id: "3",
        facts: "2026-10-13",
        note: "Started at Chest to wall. Set by Kai Mercer.",
        name: "Handstand line",
      },
    ],
    label: "Back squat, best set of 5",
    note11: "kg",
    month: "Aug",
    month2: "Sep",
    month3: "Oct",
    value7: 62.5,
    month4: "Nov",
    month5: "Dec",
    weight: 67.5,
    name13: "Chest-to-wall handstand, longest hold",
    month6: "Aug",
    month7: "Sep",
    month8: "Oct",
    month9: "Nov",
    month10: "Dec",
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
      label: "Goals need",
      values: [1, 0.02, 0.33, 0.02, 0.33, 0.02, 1, 1, 0.33],
    },
    radarChartEarlier: {
      label: "8 weeks before",
      values: [1.1, 0.02, 0.35, 0.02, 0.1, 0.02, 0.45, 0.2, 0.15],
    },
    radarChartCurrent: {
      label: "Last 8 weeks",
      values: [1.1, 0.02, 0.3, 0.02, 0.15, 0.02, 0.55, 0.15, 0.2],
    },
    barColumnShare: 0.8148148148148148,
    barColumnShare2: 0.8888888888888888,
    barColumnShare3: 0.9259259259259259,
    barColumnShare4: 0.9629629629629629,
    barColumnShare5: 1,
    barColumnShare6: 0.5625,
    barColumnShare7: 0.75,
    barColumnShare8: 0.875,
    barColumnShare9: 0.9375,
    barColumnShare10: 1,
  },
} satisfies Record<string, Partial<TrainingProfileViewProps>>;
