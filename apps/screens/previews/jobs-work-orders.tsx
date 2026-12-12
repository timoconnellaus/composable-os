import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { WorkOrders } from "../../../packs/jobs/blocks/jobs-work-orders/work-orders.tsx";
import { fakeClient, react } from "../src/fake.ts";

const job = (id: string, title: string, stage: string) => ({
  id,
  title,
  values: { title, stage, status: "open" },
});
const stage = (id: string, name: string, position: number) => ({
  id,
  title: name,
  values: { name, position },
});

const jobs = [
  job("j1", "Hot water system leaking at the base", "s1"),
  job("j2", "Toilet cistern runs constantly", "s1"),
  job("j3", "Garden tap leaking at the wall", "s2"),
];
const stages = [stage("s1", "Order received", 1), stage("s2", "Ready to book", 2)];

// record.list answers the jobs or the stages, as its input asks.
const list = (input: unknown) => ({
  items: (input as { object: string }).object === "jobs.stage" ? stages : jobs,
  nextCursor: null,
});

const hooks = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, { "record.list": list }),
);

export const width = 1024;

export default function Preview() {
  return <WorkOrders jobs={hooks} />;
}
