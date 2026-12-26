import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { UpdatesScreen } from "../../../packs/programs/blocks/programs-updates/updates-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { coachUpdates, updatePlans, updateSent, updateSetUps } from "./data/updates.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "x.programs.updates": coachUpdates,
    "x.programs.updateHistory": { sent: [updateSent] },
    "x.programs.updateSetUps": updateSetUps,
    "x.programs.updatePlans": updatePlans,
  }),
);

/** One client's answers, with the time before beside them. */
export const click = ["Priya Nair"];

export default function Preview() {
  return <UpdatesScreen programs={programs} />;
}
