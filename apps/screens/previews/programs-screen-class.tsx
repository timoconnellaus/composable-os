import {
  type ClassProgramData,
  ClassProgramView,
} from "../../../packs/programs/blocks/programs-screen-class/class-program.tsx";
import { TODAY } from "../src/fake.ts";
import { useWallUnit, WALL, WallShot } from "./data/signage.tsx";

const line = (
  exercise: string,
  sets: string,
  level: number | null = null,
  note: string | null = null,
) => ({
  level,
  exercise,
  sets,
  note,
});

const data: ClassProgramData = {
  date: TODAY,
  classTypes: [
    { id: "ct_strength", name: "Strength" },
    { id: "ct_conditioning", name: "Conditioning" },
  ],
  session: {
    classTypeId: "ct_strength",
    classTypeName: "Strength",
    name: "Week 3, day 1",
    focus: "Lower body",
    programTitle: "Spring strength",
    notes: ["Log your top set in the app."],
    pages: [
      {
        label: "Warm-up",
        rounds: 2,
        text: null,
        items: [{ label: "", lines: [line("Bike", "2 min easy"), line("Air squat", "10")] }],
        notes: [],
      },
      {
        label: "Main lifts",
        rounds: null,
        text: null,
        items: [
          {
            label: "A",
            lines: [
              line("Back squat", "5 × 5 at 75%", null, "Rest 2 minutes"),
              line("Box jump", "5 × 3"),
            ],
          },
          {
            label: "B",
            lines: [
              line("Romanian deadlift", "4 × 8"),
              line("Goblet squat", "4 × 8", 1),
              line("Front squat", "4 × 6", 3),
            ],
          },
          {
            label: "C",
            lines: [line("Walking lunge", "3 × 12 each side"), line("Plank", "3 × 45 s")],
          },
        ],
        notes: ["Build to the working weight over two warm-up sets."],
      },
      {
        label: "Finisher",
        rounds: 3,
        text: "For time, 12 minute cap",
        items: [{ label: "", lines: [line("Row", "250 m"), line("Burpee", "10")] }],
        notes: [],
      },
    ],
  },
  page: 1,
};

const UNIT = 12;
export const width = 1248;

export default function Preview() {
  useWallUnit(UNIT);
  return (
    <WallShot name="class">
      <ClassProgramView
        {...WALL}
        data={data}
        args={{ date: TODAY, classTypeId: "ct_strength", page: 1 }}
      />
    </WallShot>
  );
}
