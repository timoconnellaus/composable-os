// The job's customer on its own page (stage 104 step 18): their answer to marketing, with where
// and when they gave it (a booking on the website, a call), or the button that records it.
//
// The answer is the host's consent register, drawn by the Pipelines pack's own part and read
// through its hooks: Jobs keeps none, and the section is listed only where Pipelines is installed
// (`uses`, ADR 1385).
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { type PipelinesHooks, pipelinesWords } from "@composable-os/pack-pipelines/client";
import { OffersByText } from "../pipelines-offers/offers.tsx";
import { FieldError } from "../ui-field/field.tsx";

/** The customer section of a job's page. */
export function JobCustomer({
  jobs,
  pipelines,
  jobId,
  words,
}: {
  jobs: Pick<JobsHooks, "useJobSummary">;
  pipelines: Pick<PipelinesHooks, "useOffers" | "useRecordOffers">;
  jobId: string;
  /** The product's own words (`pipelines.<key>`). */
  words?: Readonly<Record<string, string>>;
}) {
  const job = jobs.useJobSummary(jobId);
  if (job.error) return <FieldError>We could not load the customer.</FieldError>;
  if (!job.data) return <p aria-busy="true">Loading…</p>;
  const customer = job.data.customer;
  if (!customer) return <p className="text-sm text-muted-foreground">No customer yet</p>;
  return (
    <OffersByText
      key={customer}
      words={pipelinesWords(words)}
      pipelines={pipelines}
      personId={customer}
    />
  );
}
