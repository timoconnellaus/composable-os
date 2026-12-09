import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { ScheduleDay } from "../../../packs/jobs/blocks/jobs-schedule/day.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { answers } from "./data/jobs.ts";

const rostering = createRosteringHooks(
  react,
  fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, answers),
);

export const width = 1280;

export default function Preview() {
  return <ScheduleDay rostering={rostering} />;
}
