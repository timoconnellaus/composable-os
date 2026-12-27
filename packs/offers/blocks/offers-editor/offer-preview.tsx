// What members see of an offer, beside the editor and live as it is typed (stage 170): its name,
// who it is for, and a plan or a pass with the usual price crossed out and what they pay. A picture
// from the pack's own words (`exampleOf`): what is charged is the host's.
// Drawn from the mock-up .kim/mockups/gym/offers/gym.html, "New offer".
import {
  type Example,
  exampleOf,
  givesOf,
  type OfferForm,
  type OfferNames,
  whenOf,
  whoOf,
} from "@composable-os/pack-offers/client";
import { cn } from "../ui-utils/utils.ts";

/** How many of the things it is on the preview shows. */
const SHOWN = 2;

export function OfferPreview({
  form,
  names,
  examples,
  currency,
}: {
  form: OfferForm;
  names: OfferNames;
  /** What it is on, with a price. */
  examples: readonly Example[];
  currency: string | null;
}) {
  const priced = examples
    .flatMap((example) => {
      const price = exampleOf(form, example, currency);
      return price ? [{ example, price }] : [];
    })
    .slice(0, SHOWN);
  const gives = givesOf(form, names, currency);
  const when = whenOf(form);
  return (
    <section
      className="flex flex-col gap-2"
      aria-label="What people see"
      data-cos="part:offers.discount.preview"
    >
      <span className="text-xs text-muted-foreground">What people see</span>
      <div className="dark flex min-h-72 flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground">
        <div className="flex flex-col gap-0.5">
          <span
            className={cn(
              "font-heading text-xl tracking-tight break-words",
              !form.name.trim() && "text-muted-foreground",
            )}
          >
            {form.name.trim() || "Your offer"}
          </span>
          <span className="text-sm text-muted-foreground">{whoOf(form, names)}</span>
        </div>
        {gives ? <span className="text-sm font-medium">{gives}</span> : null}
        {priced.length ? (
          <ul className="flex flex-col gap-2">
            {priced.map(({ example, price }) => (
              <li
                key={example.id}
                className="flex flex-col gap-0.5 rounded-xl border border-border bg-card px-3 py-2.5"
              >
                <span className="text-sm font-medium">{example.title}</span>
                <s className="text-xs text-muted-foreground">
                  <span className="sr-only">Usually </span>
                  {price.usual}
                </s>
                <span className="text-sm">{price.now}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {when ? <span className="text-xs text-muted-foreground">{when}</span> : null}
        {form.byCode ? (
          <span className="text-xs text-muted-foreground">
            {form.code.trim() ? `With the code ${form.code.trim().toUpperCase()}` : "With a code"}
          </span>
        ) : null}
        <span
          aria-hidden="true"
          className="mt-auto rounded-full bg-primary py-2.5 text-center text-sm font-medium text-primary-foreground"
        >
          Join
        </span>
      </div>
    </section>
  );
}
