// Where a job stands on the business's pipelines, on the job's own page (stage 104 step 18): its
// quote's card, how long it has been on its step, who looks after it, and a link to it.
//
// The cards are the Pipelines pack's, read through its own hooks: Jobs keeps none, and the section
// is listed only where Pipelines is installed (`uses`, ADR 1385).
import type { ScreenLinks } from "@composable-os/client";
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { type PipelinesHooks, standsWords } from "@composable-os/pack-pipelines/client";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DetailItem, DetailList } from "../ui-record/record.tsx";

/** The most records one read answers for (`x.pipelines.cardsAbout`), the job itself among them. */
const RECORDS_MAX = 50;

/** The pipelines section of a job's page. */
export function JobPipelines({
  jobs,
  pipelines,
  jobId,
  links,
}: {
  jobs: Pick<JobsHooks, "useJobQuote">;
  pipelines: Pick<PipelinesHooks, "useCardsAbout" | "useStaff">;
  jobId: string;
  links?: ScreenLinks;
}) {
  const quotes = jobs.useJobQuote(jobId);
  const records = quotes.data
    ? [
        { object: "jobs.job", id: jobId },
        ...quotes.data.quoteIds.slice(0, RECORDS_MAX - 1).map((id) => ({ object: "quote", id })),
      ]
    : [];
  const cards = pipelines.useCardsAbout(records);
  const staff = pipelines.useStaff();
  if (quotes.error || cards.error) return <FieldError>We could not load the pipelines.</FieldError>;
  if (!cards.data) return <PageSkeleton inPage shape="list" label="the pipelines" />;
  const { items, now } = cards.data;
  if (!items.length) return <p className="text-sm text-muted-foreground">Not on a pipeline yet</p>;
  const names = new Map((staff.data?.items ?? []).map((u) => [u.id, u.name ?? ""]));
  return (
    <ul className="grid gap-4">
      {items.map((card) => {
        const owner = card.ownerId ? names.get(card.ownerId) : null;
        return (
          <li key={card.id} className="grid justify-items-start gap-3">
            <DetailList className="grid gap-3">
              <DetailItem
                label={card.pipeline}
                value={standsWords(card.step, card.stepSince, now)}
              />
              {owner && <DetailItem label="Looked after by" value={owner} />}
            </DetailList>
            {links && (
              <Button asChild variant="outline">
                <a href={links.record("pipelines.card", card.id)}>Open card</a>
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
