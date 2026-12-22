import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { ScheduleDay } from "../../../packs/jobs/blocks/jobs-schedule/day.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { answers, jobsAnswers } from "./data/jobs.ts";

const rostering = createRosteringHooks(
  react,
  fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, answers),
);
const jobs = createJobsHooks(react, fakeClient<JobsOperations>(JOBS_HOOKS_CALL, jobsAnswers));

export const width = 1280;

export default function Preview() {
  return <ScheduleDay rostering={rostering} jobs={jobs} />;
}
