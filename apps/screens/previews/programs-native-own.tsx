import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { TrainingTab } from "../../../packs/programs/blocks/programs-native-training/training-tab.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { ownBank, ownTraining } from "./data/own-workouts.ts";
import { listRead, progress, today } from "./data/programs.ts";
import { resultsAnswers } from "./data/results.ts";
import { noUpdates } from "./data/updates.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    ...resultsAnswers,
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    // No program and no coach: what they do is their own.
    "x.programs.today": { ...today, sessions: [] },
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.progress": { ...progress, assignments: [], own: 14 },
    "x.programs.ownTraining": ownTraining,
    "x.programs.ownBank": ownBank,
    "x.programs.updatesMine": noUpdates,
    "my.list": listRead,
  }),
);

/** A workout under way: two exercises, a set of each ticked and the rest counting. */
export const click = [
  "Start a workout",
  "New workout",
  { role: "checkbox", name: "Back squat" },
  { role: "checkbox", name: "Bench press" },
  "Done (2)",
  { role: "checkbox", name: "Set 1, Back squat, done" },
];

export default function Preview() {
  return <TrainingTab programs={programs} />;
}
