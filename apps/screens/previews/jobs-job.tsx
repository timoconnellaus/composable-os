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
import spout from "../../../.kim/mockups/shared/assets/1f2221347f717451.jpg";
import coil from "../../../.kim/mockups/shared/assets/6a5f5b5f73eef7f4.jpg";
import tap from "../../../.kim/mockups/shared/assets/9de77fec4f941009.jpg";
import { RecordSection } from "../../../blocks/ui-record/record.tsx";
import { JobCustomer } from "../../../packs/jobs/blocks/jobs-job/customer.tsx";
import { JobPhotos } from "../../../packs/jobs/blocks/jobs-job/photos.tsx";
import { JobPipelines } from "../../../packs/jobs/blocks/jobs-job/pipelines.tsx";
import { JobQuoteSection } from "../../../packs/jobs/blocks/jobs-job/quote.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { customerAnswer, jobCards, jobQuote, jobQuoteFor, tradeWords } from "./data/jobs.ts";

const jobs = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "x.jobs.jobQuote": jobQuote,
    "x.jobs.jobSummary": { customer: "per_1" } as never,
    "x.jobs.jobPhotos": {
      jobId: "job_1",
      title: "Garden tap leaking at the wall",
      zone: "Australia/Sydney",
      more: false,
      photos: [
        {
          id: "ph_3",
          picture: "tap",
          takenAt: "2026-12-06T21:14:00.000Z",
          sent: false,
          takenByName: "Dale Nguyen",
          visit: {
            id: "vis_2",
            starts: "2026-12-06T20:30:00.000Z",
            ends: "2026-12-06T21:30:00.000Z",
            zone: "Australia/Sydney",
          },
        },
        {
          id: "ph_2",
          picture: "coil",
          takenAt: "2026-12-06T20:41:00.000Z",
          sent: false,
          takenByName: "Dale Nguyen",
          visit: {
            id: "vis_2",
            starts: "2026-12-06T20:30:00.000Z",
            ends: "2026-12-06T21:30:00.000Z",
            zone: "Australia/Sydney",
          },
        },
        {
          id: "ph_1",
          picture: "spout",
          takenAt: "2026-12-03T03:26:00.000Z",
          sent: false,
          takenByName: "Dale Nguyen",
          visit: {
            id: "vis_1",
            starts: "2026-12-03T03:00:00.000Z",
            ends: "2026-12-03T04:00:00.000Z",
            zone: "Australia/Sydney",
          },
        },
      ],
    },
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
const pictures: Record<string, string> = { tap, coil, spout };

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
        content={<JobCustomer jobs={jobs} pipelines={pipelines} jobId="job_1" words={tradeWords} />}
      />
      <RecordSection
        label="Quote"
        content={<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />}
      />
      <RecordSection
        label="Photos"
        content={<JobPhotos jobs={jobs} jobId="job_1" pictureOf={(file) => pictures[file] ?? ""} />}
      />
      <RecordSection
        label="Pipelines"
        content={<JobPipelines jobs={jobs} pipelines={pipelines} jobId="job_1" links={links} />}
      />
    </div>
  );
}
