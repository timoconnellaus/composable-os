// The page of one thing a business sells online (stage 101, ADR 1360): a banner with its name and
// one line over its picture, a few facts, who it is for, what they can do by the end, something
// to try first, the coach, what is inside, members' reviews, and the offer (a price and one
// button) kept in view: beside the page on a wide window, a bar at the foot of a phone.
//
// It draws what it is given and decides nothing: every part but the name is left out when empty,
// so a page with nothing written is the name on the brand colour, the facts and what is inside.
// The middle (`inside`) is the seller's own: weeks of sessions for a program, lessons for a course.
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon, ChevronDownIcon, StarIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

export interface SalePageReview {
  id: string;
  /** The first name it is shown under. */
  by: string;
  stars: number;
  words?: string | null;
}

export interface SalePageInside {
  key: string;
  /** "Weeks 1 to 4", or a section's name. */
  title: string;
  detail?: string | null;
  lines: {
    key: string;
    title: string;
    detail?: string | null;
    /** A press on the line: "Open", "Watch the preview". */
    action?: ReactNode;
  }[];
}

/** The headings, in the reader's language. */
export interface SalePageLabels {
  whoFor: string;
  byTheEnd: string;
  coach: string;
  inside: string;
  /** "Try a session". Needed only with a `sample`. */
  sample?: string;
  reviews: string;
  /** "4 out of 5", for a screen reader. */
  stars: (n: number) => string;
}

export interface SalePageProps {
  title: string;
  /** A line above the name: "Online program", "Week 2 of 6". */
  kicker?: string | null;
  summary?: string | null;
  /** The banner picture's address. Without one the name sits on the brand colour. */
  cover?: string | null;
  /** Short facts under the banner: "6 weeks", "3 sessions a week". */
  facts?: readonly string[];
  whoFor?: string | null;
  byTheEnd?: readonly string[];
  /** Something to watch before buying (a trailer), as it is. */
  watch?: ReactNode;
  /** A session to try before buying: its name and what it holds, an exercise to a line. */
  sample?: { title: string; lines: readonly string[] } | null;
  coach?: { name: string; about?: string | null; photo?: string | null } | null;
  inside?: readonly SalePageInside[];
  reviews?: readonly SalePageReview[];
  /** The price and the one button, or "Included" and Start. Left out: no offer is drawn. */
  offer?: ReactNode;
  /** Anything after the reviews: a member's own review. */
  children?: ReactNode;
  labels: SalePageLabels;
  className?: string;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function SalePageStars({ stars, label }: { stars: number; label: string }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon
          key={n}
          aria-hidden
          className={cn("size-4", n <= stars ? "fill-mark-ink text-mark-ink" : "text-border")}
        />
      ))}
    </span>
  );
}

export function SalePage({
  title,
  kicker,
  summary,
  cover,
  facts = [],
  whoFor,
  byTheEnd = [],
  watch,
  sample,
  coach,
  inside = [],
  reviews = [],
  offer,
  children,
  labels,
  className,
}: SalePageProps) {
  const [open, setOpen] = useState<string | null>(
    inside.length === 1 ? (inside[0]?.key ?? null) : null,
  );
  return (
    <article
      data-slot="sale-page"
      className={cn("flex flex-col", offer ? "phone:pb-24" : null, className)}
      aria-labelledby="sale-page-title"
    >
      <header
        data-slot="sale-page-banner"
        className={cn(
          "relative flex min-h-56 flex-col justify-end overflow-hidden rounded-xl bg-hero p-8 text-hero-foreground phone:min-h-48 phone:rounded-none phone:p-5",
          cover && "min-h-80 bg-cover bg-center phone:min-h-64",
        )}
        style={cover ? { backgroundImage: `url(${cover})` } : undefined}
      >
        {cover ? (
          <div
            aria-hidden
            className="absolute inset-0 bg-linear-to-t from-black/75 via-black/25 to-transparent"
          />
        ) : null}
        <div className={cn("relative flex flex-col gap-2", cover && "text-white")}>
          {kicker ? (
            <span className={cn("text-sm font-medium opacity-90", !cover && "text-hero-mark")}>
              {kicker}
            </span>
          ) : null}
          <h1 id="sale-page-title" className="text-4xl font-bold phone:text-3xl">
            {title}
          </h1>
          {summary ? <p className="max-w-2xl text-lg phone:text-base">{summary}</p> : null}
        </div>
      </header>
      <div
        className={cn(
          "grid gap-8 py-8 phone:px-4 phone:py-5",
          offer ? "grid-cols-[minmax(0,1fr)_20rem] phone:grid-cols-1" : "grid-cols-1",
        )}
      >
        <div className="flex min-w-0 flex-col gap-8 phone:gap-6">
          {facts.length ? (
            <ul className="flex flex-wrap gap-2" data-slot="sale-page-facts">
              {facts.map((fact) => (
                <li key={fact} className="rounded-full bg-muted px-3 py-1 text-sm font-medium">
                  {fact}
                </li>
              ))}
            </ul>
          ) : null}
          {whoFor ? (
            <Section title={labels.whoFor}>
              <p className="whitespace-pre-line text-base">{whoFor}</p>
            </Section>
          ) : null}
          {byTheEnd.length ? (
            <Section title={labels.byTheEnd}>
              <ul className="flex flex-col gap-2">
                {byTheEnd.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-base">
                    <CheckIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-ink" />
                    {line}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {watch}
          {sample?.lines.length ? (
            <Section title={labels.sample ?? sample.title}>
              <div
                className="flex flex-col gap-2 rounded-xl border border-border p-4"
                data-slot="sale-page-sample"
              >
                {labels.sample ? <span className="font-medium">{sample.title}</span> : null}
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {sample.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </Section>
          ) : null}
          {coach?.name ? (
            <Section title={labels.coach}>
              <div className="flex items-center gap-3">
                {coach.photo ? (
                  <span
                    aria-hidden
                    className="size-16 shrink-0 rounded-full bg-muted bg-cover bg-center"
                    style={{ backgroundImage: `url(${coach.photo})` }}
                  />
                ) : null}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-base font-semibold">{coach.name}</span>
                  {coach.about ? (
                    <span className="text-sm text-muted-foreground">{coach.about}</span>
                  ) : null}
                </div>
              </div>
            </Section>
          ) : null}
          {inside.length ? (
            <Section title={labels.inside}>
              <div className="flex flex-col overflow-hidden rounded-xl border border-border">
                {inside.map((part, i) => (
                  <div key={part.key} className={cn(i > 0 && "border-t border-border")}>
                    <button
                      type="button"
                      aria-expanded={open === part.key}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setOpen(open === part.key ? null : part.key)}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="text-base font-semibold">{part.title}</span>
                        {part.detail ? (
                          <span className="text-sm text-muted-foreground">{part.detail}</span>
                        ) : null}
                      </span>
                      <ChevronDownIcon
                        aria-hidden
                        className={cn(
                          "size-5 shrink-0 text-muted-foreground transition-transform",
                          open === part.key && "rotate-180",
                        )}
                      />
                    </button>
                    {open === part.key ? (
                      <ul className="flex flex-col gap-2.5 px-4 pb-4">
                        {part.lines.map((line) => (
                          <li key={line.key} className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 flex-col">
                              <span className="text-base">{line.title}</span>
                              {line.detail ? (
                                <span className="text-sm text-muted-foreground">{line.detail}</span>
                              ) : null}
                            </span>
                            {line.action}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
            </Section>
          ) : null}
          {reviews.length ? (
            <Section title={labels.reviews}>
              <div
                className="grid grid-cols-2 gap-3 phone:grid-cols-1"
                data-slot="sale-page-reviews"
              >
                {reviews.map((review) => (
                  <figure key={review.id} className="flex flex-col gap-2 rounded-xl bg-muted p-4">
                    <SalePageStars stars={review.stars} label={labels.stars(review.stars)} />
                    {review.words ? (
                      <blockquote className="text-base">{review.words}</blockquote>
                    ) : null}
                    <figcaption className="text-sm text-muted-foreground">{review.by}</figcaption>
                  </figure>
                ))}
              </div>
            </Section>
          ) : null}
          {children}
        </div>
        {offer ? (
          <aside
            data-slot="sale-page-offer"
            className="sticky top-6 flex flex-col gap-3 self-start rounded-xl border border-border bg-background p-5 phone:fixed phone:inset-x-0 phone:top-auto phone:bottom-0 phone:z-20 phone:rounded-none phone:border-x-0 phone:border-b-0 phone:px-4 phone:py-3"
          >
            {offer}
          </aside>
        ) : null}
      </div>
    </article>
  );
}
