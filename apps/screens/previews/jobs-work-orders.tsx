import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { WorkOrders } from "../../../packs/jobs/blocks/jobs-work-orders/work-orders.tsx";
import { fakeClient, react } from "../src/fake.ts";

const job = (id: string, title: string, stage: string, more: Record<string, unknown> = {}) => ({
  id,
  title,
  values: { title, stage, status: "open", pricing: "callout", ...more },
});
const stage = (id: string, name: string, position: number) => ({
  id,
  title: name,
  values: { name, position },
});

const jobs = [
  job("j1", "Hot water system leaking at the base", "s1"),
  job("j2", "Toilet cistern runs constantly", "s1"),
  job("j4", "No hot water since last night", "s1", { urgent: true }),
  job("j3", "Garden tap leaking at the wall", "s2"),
];
const stages = [stage("s1", "Order received", 1), stage("s2", "Ready to book", 2)];

const orders = [
  { id: "o1", values: { job: "j1", number: "WO-20418", spendingLimit: 500 } },
  { id: "o2", values: { job: "j2", number: "WO-20431", spendingLimit: 500 } },
  { id: "o3", values: { job: "j3", number: "RR-7712", spendingLimit: 350 } },
];

// record.list answers the jobs, the stages or the work orders, as its input asks.
const list = (input: unknown) => {
  const object = (input as { object: string }).object;
  return {
    items: object === "jobs.stage" ? stages : object === "jobs.order" ? orders : jobs,
    nextCursor: null,
  };
};

const hooks = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "record.list": list,
    "settings.get": { baseCurrency: "AUD" },
  }),
);

export const width = 1024;

export default function Preview() {
  return <WorkOrders jobs={hooks} />;
}
