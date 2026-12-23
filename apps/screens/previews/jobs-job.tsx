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
import { JobHeader } from "../../../packs/jobs/blocks/jobs-job/header.tsx";
import { JobInvoices } from "../../../packs/jobs/blocks/jobs-job/invoices.tsx";
import { JobPhotos } from "../../../packs/jobs/blocks/jobs-job/photos.tsx";
import { JobPipelines } from "../../../packs/jobs/blocks/jobs-job/pipelines.tsx";
import { JobQuoteSection } from "../../../packs/jobs/blocks/jobs-job/quote.tsx";
import { JobVisits } from "../../../packs/jobs/blocks/jobs-job/visits.tsx";
import { fakeClient, react } from "../src/fake.ts";
import {
  customerAnswer,
  jobCards,
  jobContacts,
  jobPage,
  jobPhotos,
  jobPicture,
  jobQuote,
  jobQuoteFor,
  jobRecords,
  jobStaff,
  tradeWords,
} from "./data/jobs.ts";

const jobs = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "x.jobs.jobQuote": jobQuote,
    "x.jobs.jobSummary": jobPage,
    "x.jobs.quoteFor": jobQuoteFor,
    "settings.get": { baseCurrency: "AUD" },
    "record.contacts": jobContacts,
    "record.list": jobRecords,
    "x.jobs.jobPhotos": jobPhotos,
    "user.list": jobStaff,
  }),
);
/** A job whose quote has not gone: what the header offers then. */
const unsent = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "x.jobs.jobQuote": { ...jobQuote, jobId: "job_2", quote: null, quoteIds: [], quotes: [] },
    "x.jobs.quoteFor": {
      ...jobQuoteFor,
      jobId: "job_2",
      current: null,
      inStep: null,
      sameCustomer: null,
    },
  }),
);
const pipelines = createPipelinesHooks(
  react,
  fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
    "x.pipelines.cardsAbout": jobCards,
    "contact.offers": { items: [customerAnswer] },
    "user.list": jobStaff as never,
  }),
);
const links = {
  screen: (key: string) => `#${key}`,
  record: (object: string) => `#${object}`,
  list: (object: string) => `#${object}`,
  go: () => {},
  refresh: async () => {},
};

export const width = 640;

export default function Preview() {
  return (
    <div className="grid gap-8">
      <div className="flex justify-end">
        <JobHeader jobs={unsent} jobId="job_2" links={links} />
      </div>
      <RecordSection
        label="Customer"
        content={<JobCustomer jobs={jobs} pipelines={pipelines} jobId="job_1" words={tradeWords} />}
      />
      <RecordSection
        label="Quote"
        content={<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />}
      />
      <RecordSection
        label="Pipelines"
        content={<JobPipelines jobs={jobs} pipelines={pipelines} jobId="job_1" links={links} />}
      />
      <RecordSection label="Visits" content={<JobVisits jobs={jobs} jobId="job_1" />} />
      <RecordSection
        label="Invoices"
        content={<JobInvoices jobs={jobs} jobId="job_1" links={links} />}
      />
      <RecordSection
        label="Photos"
        content={<JobPhotos jobs={jobs} jobId="job_1" fileHref={jobPicture} />}
      />
    </div>
  );
}
