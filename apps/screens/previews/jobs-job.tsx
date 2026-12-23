import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import {
  createPipelinesHooks,
  PIPELINES_HOOKS_CALL,
  type PipelinesOperations,
} from "@composable-os/pack-pipelines/client";
import { RecordSection } from "../../../blocks/ui-record/record.tsx";
import { JobCustomer } from "../../../packs/jobs/blocks/jobs-job/customer.tsx";
import { JobPipelines } from "../../../packs/jobs/blocks/jobs-job/pipelines.tsx";
import { JobQuoteSection } from "../../../packs/jobs/blocks/jobs-job/quote.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { customerAnswer, jobCards, jobQuote, jobQuoteFor, tradeWords } from "./data/jobs.ts";

const jobs = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "x.jobs.jobQuote": jobQuote,
    "x.jobs.jobSummary": { customer: "per_1" } as never,
    "x.jobs.quoteFor": jobQuoteFor,
    "settings.get": { baseCurrency: "AUD" },
  }),
);
const pipelines = createPipelinesHooks(
  react,
  fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
    "x.pipelines.cardsAbout": jobCards,
    "contact.offers": { items: [customerAnswer] },
    "user.list": { items: [{ id: "usr_tess", name: "Tess Moran" }], nextCursor: null } as never,
  }),
);
const links = {
  screen: (key: string) => `#${key}`,
  record: (object: string) => `#${object}`,
  list: (object: string) => `#${object}`,
  go: () => {},
};

export const width = 640;

export default function Preview() {
  return (
    <div className="grid gap-8">
      <RecordSection
        label="Customer"
        content={
          <JobCustomer jobs={jobs} pipelines={pipelines} jobId="job_1" words={tradeWords} />
        }
      />
      <RecordSection
        label="Quote"
        content={<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />}
      />
      <RecordSection
        label="Pipelines"
        content={<JobPipelines jobs={jobs} pipelines={pipelines} jobId="job_1" links={links} />}
      />
    </div>
  );
}
