// A member's own workouts, for the previews of the phone's Training tab and the workout screens.
// The seams' answers are shaped as the host gives them (stage 143).
import type { OwnBank, OwnExercise, OwnTraining } from "@composable-os/pack-programs/client";
import { dayAfter, TODAY } from "../../src/fake.ts";

const none = { load: null, reps: null, seconds: null, metres: null };
type Set = OwnExercise["last"][number];
const three = (set: Set): Set[] => [{ ...set }, { ...set }, { ...set }];
const gym = (
  id: string,
  name: string,
  measure: OwnExercise["measure"] = "weight_reps",
  last: Set[] = [],
  lastDay: string | null = null,
): OwnExercise => ({
  id,
  name,
  measure,
  own: false,
  lastDay: last.length ? (lastDay ?? dayAfter(-2)) : null,
  last,
  best: last.length
    ? {
        ...none,
        load: last[0]?.load ?? null,
        reps: last[0]?.reps ?? null,
        seconds: last[0]?.seconds ?? null,
        metres: last[0]?.metres ?? null,
      }
    : null,
});

export const ownBank: OwnBank = {
  exercises: [
    gym("own_squat", "Back squat", "weight_reps", three({ load: 65, reps: 5 })),
    gym("own_bench", "Bench press", "weight_reps", three({ load: 40, reps: 8 }), dayAfter(-5)),
    gym("own_split", "Bulgarian split squat"),
    gym("own_hollow", "Hollow body hold", "hold"),
    gym("own_press", "Overhead press", "weight_reps", three({ load: 30, reps: 6 }), dayAfter(-5)),
    gym("own_plank", "Plank", "hold", three({ seconds: 45 }), dayAfter(-9)),
    gym("own_ring", "Ring row", "reps", three({ reps: 10 })),
    gym("own_rdl", "Romanian deadlift", "weight_reps", three({ load: 60, reps: 8 })),
    gym("own_row", "Rower", "distance", [{ metres: 2000, seconds: 521 }], dayAfter(-5)),
    { ...gym("own_carry", "Zercher carry", "distance"), own: true },
  ],
};

const item = (id: string, sets: Set[]) => {
  const e = ownBank.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`no exercise ${id}`);
  return { exercise: id, name: e.name, measure: e.measure, sets };
};

export const ownTraining: OwnTraining = {
  today: TODAY,
  allowed: true,
  ownExercises: true,
  goal: { perWeek: 3, thisWeek: 1, weeksInARow: 5 },
  workouts: [
    {
      id: "wrk_lower",
      key: "kept-lower-body",
      changedAt: 1,
      name: "Lower body",
      exercises: [
        item("own_squat", three({ load: 65, reps: 5 })),
        item("own_rdl", three({ load: 60, reps: 8 })),
        item("own_split", three({ load: 12, reps: 10 })),
        item("own_plank", three({ seconds: 45 })),
      ],
      lastDone: dayAfter(-2),
    },
    {
      id: "wrk_row",
      key: "kept-row-and-core",
      changedAt: 1,
      name: "Row and core",
      exercises: [
        item("own_row", [{ metres: 2000, seconds: 521 }]),
        item("own_hollow", three({ seconds: 30 })),
        item("own_ring", three({ reps: 10 })),
      ],
      lastDone: dayAfter(-5),
    },
  ],
  open: [
    {
      id: "ses_upper",
      key: "own-upper-body",
      changedAt: 1,
      name: "Upper body",
      date: dayAfter(1),
      state: "planned",
      startedAt: null,
      minutes: null,
      workoutKey: null,
      exercises: [
        item("own_ring", three({ reps: 10 })),
        item("own_press", three({ load: 32.5, reps: 6 })),
      ],
    },
  ],
  done: [],
};
