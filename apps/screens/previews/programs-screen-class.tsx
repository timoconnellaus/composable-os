import {
  type ClassProgramData,
  ClassProgramView,
} from "../../../packs/programs/blocks/programs-screen-class/class-program.tsx";
import { TODAY } from "../src/fake.ts";
import { useWallUnit, WALL, WallShot } from "./data/signage.tsx";

/** An exercise on a lane: its name, its target as written, its tempo. */
const ex = (name: string, rx = "", tempo = "", note = "") => ({ name, rx, tempo, note });
const lv = (
  level: number,
  exercises: ReturnType<typeof ex>[],
  alternatives: ReturnType<typeof ex>[] = [],
) => ({
  level,
  exercises,
  alternatives,
  notes: [],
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
    focus: "Pressing",
    programTitle: "Spring strength",
    notes: [],
    pages: [
      {
        label: "Warm-up",
        warmup: true,
        rounds: null,
        roundsNote: null,
        loading: null,
        loadingText: null,
        text: "Wrists, shoulders and a light forward fold",
        drills: [ex("Scap push-ups", "× 10"), ex("Wrist rocks", "30 sec")],
        groups: [],
        notes: [],
      },
      {
        label: "A",
        warmup: false,
        rounds: "4 rounds",
        roundsNote: "rest 90 sec between",
        loading: null,
        loadingText: null,
        text: null,
        drills: [],
        groups: [
          {
            kind: "levels",
            movements: [
              {
                label: "A1",
                name: "Press",
                kind: "levels",
                everyone: [],
                levels: [
                  lv(1, [ex("Incline push-up", "× 8")]),
                  lv(2, [ex("Push-up", "× 8", "3010")]),
                  lv(3, [ex("Pike push-up", "× 6", "3010")], [ex("Box pike push-up")]),
                  lv(4, [ex("Wall handstand push-up", "× 5")]),
                  lv(5, [ex("Deficit handstand push-up", "× 5")]),
                ],
                notes: [],
              },
              {
                label: "A2",
                name: "Pull",
                kind: "levels",
                everyone: [],
                levels: [
                  lv(1, [ex("Ring row", "× 8"), ex("Dead hang", "20 sec")]),
                  lv(2, [ex("Banded chin-up", "× 6")]),
                  lv(3, [ex("Chin-up", "× 6")]),
                  lv(4, [ex("Pull-up", "× 6", "31X1")]),
                  lv(5, [ex("Weighted pull-up", "× 5")]),
                ],
                notes: [],
              },
            ],
            rows: [{ level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }, { level: 5 }],
          },
        ],
        notes: [],
      },
      {
        label: "B",
        warmup: false,
        rounds: "3 rounds",
        roundsNote: null,
        loading: null,
        loadingText: null,
        text: null,
        drills: [],
        groups: [
          {
            kind: "all",
            movements: [
              {
                label: "B1",
                name: "",
                kind: "all",
                everyone: [ex("Hollow hold", "30 sec")],
                levels: [],
                notes: [],
              },
            ],
            rows: [],
          },
        ],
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
