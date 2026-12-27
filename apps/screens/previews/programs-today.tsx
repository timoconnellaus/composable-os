import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { Today } from "../../../packs/programs/blocks/programs-today/today.tsx";
import { fakeClient, react, TODAY } from "../src/fake.ts";
import { sessionGet, today } from "./data/programs.ts";
import { resultsAnswers } from "./data/results.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    ...resultsAnswers,
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.today": today,
    // Nothing waits for a date and nothing starts later.
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.sessionGet": sessionGet,
  }),
);

export const width = 880;

export default function Preview() {
  return <Today programs={programs} date={TODAY} />;
}

/** The picture shows the day's strength session open, half done. */
export const click = "Lower body A";
