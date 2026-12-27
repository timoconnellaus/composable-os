// The job's customer on its own page (stage 104 step 18): their name, the job's address, their
// phone and their answer to marketing, with where and when they gave it (a booking on the website,
// a call), or the button that records it.
//
// The answer is the host's consent register, drawn by the Pipelines pack's own part and read
// through its hooks: Jobs keeps none, and the section is listed only where Pipelines is installed
// (`uses`, ADR 1385).
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { type PipelinesHooks, pipelinesWords } from "@composable-os/pack-pipelines/client";
import { OffersByText } from "../pipelines-offers/offers.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/** One line about the customer, laid out as the answer to marketing below it is. */
function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline gap-3 text-sm">
      <dt className="w-20 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{value}</dd>
    </div>
  );
}

/** The customer section of a job's page. */
export function JobCustomer({
  jobs,
  pipelines,
  jobId,
  words,
}: {
  jobs: Pick<JobsHooks, "useJobSummary" | "useContacts">;
  pipelines: Pick<PipelinesHooks, "useOffers" | "useRecordOffers">;
  jobId: string;
  /** The product's own words (`pipelines.<key>`). */
  words?: Readonly<Record<string, string>>;
}) {
  const job = jobs.useJobSummary(jobId);
  const contacts = jobs.useContacts(jobId);
  if (job.error || contacts.error) return <FieldError>We could not load the customer.</FieldError>;
  if (!job.data || !contacts.data) return <PageSkeleton inPage shape="list" label="the customer" />;
  const customer = job.data.customer;
  if (!customer) return <p className="text-sm text-muted-foreground">No customer yet</p>;
  const person = contacts.data.contacts.find((c) => c.personId === customer);
  return (
    <div className="grid gap-2">
      <dl className="grid gap-2 empty:hidden">
        <Detail label="Name" value={person?.name} />
        <Detail label="Address" value={job.data.site?.address ?? job.data.site?.name} />
        <Detail label="Mobile" value={person?.phone} />
      </dl>
      <OffersByText
        key={customer}
        words={pipelinesWords(words)}
        pipelines={pipelines}
        personId={customer}
      />
    </div>
  );
}
