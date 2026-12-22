import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { TodayScreen } from "../../../packs/programs/blocks/programs-native-today/today-screen.tsx";
import { fakeClient, react, TODAY } from "../src/fake.ts";
import { listRead, progress, today } from "./data/programs.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.today": today,
    // Nothing waits for a date and nothing starts later.
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.progress": progress,
    "my.list": listRead,
  }),
);

export default function Preview() {
  return <TodayScreen programs={programs} date={TODAY} onOpen={() => undefined} />;
}
