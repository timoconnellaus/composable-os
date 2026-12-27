import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { TrainingTab } from "../../../packs/programs/blocks/programs-native-training/training-tab.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { ownBank, ownTraining } from "./data/own-workouts.ts";
import { listRead, progress, today } from "./data/programs.ts";
import { updatesMine } from "./data/updates.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.today": today,
    "x.programs.ownTraining": ownTraining,
    "x.programs.ownBank": ownBank,
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.progress": progress,
    "x.programs.updatesMine": updatesMine,
    "my.list": listRead,
  }),
);

/** The first of the four questions, one a screen. */
export const click = ["Weekly update"];

export default function Preview() {
  return <TrainingTab programs={programs} />;
}
