import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { ProgressScreen } from "../../../packs/programs/blocks/programs-native-progress/progress-screen.tsx";
import { fakeClient, react, TODAY } from "../src/fake.ts";
import { historyOf, listRead, progress } from "./data/programs.ts";
import { resultsAnswers } from "./data/results.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    ...resultsAnswers,
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.progress": progress,
    "x.programs.history": historyOf,
    "my.list": listRead,
  }),
);

/** Opens Back squat, so its logged sets (day, set and what was done) show. */
export const click = "Back squat";

export default function Preview() {
  return <ProgressScreen programs={programs} today={TODAY} onBack={() => undefined} />;
}
