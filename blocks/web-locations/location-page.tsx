// One location's page on the company's website (stage 168, ADR 2286), for anyone: what it looks
// like, where it is and how to get in, what it has, and its hours. The same facts as the phone
// app's (native-locations). Everything here is what the business wrote about it (`location.page`)
// and its hours as the host works them out (`openingHours.now`); a thing it has not said is left
// out, never "no". `Locations` lists them, for a business with more than one.
import {
  callUrl,
  type LocationHooks,
  locationsToPick,
  type OpeningHoursHooks,
  type OpeningNow,
  openLine,
  openNowWord,
  specialDayDates,
  specialDayLine,
  staffedLine,
  weekLines,
} from "@composable-os/client";
import type { ReactNode } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/** Every location, each a link to its page. Nothing with one location. */
export function Locations({
  locations,
  href,
}: {
  locations: Pick<LocationHooks, "useLocations">;
  /** A location's page on this site. */
  href: (id: string) => string;
}) {
  const items = locationsToPick(locations.useLocations().data?.items);
  if (!items.length) return null;
  return (
    <ul className="grid gap-2 sm:grid-cols-2" aria-label="Locations">
      {items.map((l) => (
        <li key={l.id} className="grid gap-1 rounded-md border p-4">
          <a className="font-medium underline underline-offset-4" href={href(l.id)}>
            {l.name}
          </a>
          {l.address ? (
            <span className="whitespace-pre-line text-muted-foreground text-sm">{l.address}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function LocationPage({
  locations,
  hours,
  id,
}: {
  locations: Pick<LocationHooks, "useLocationPage">;
  hours: OpeningHoursHooks;
  id: string;
}) {
  const page = locations.useLocationPage(id);
  const now = hours.useOpeningNow(id);
  const l = page.data;
  if (!l) {
    return page.isPending ? (
      <PageSkeleton inPage shape="record" label="this location" />
    ) : (
      <FieldError>We could not load this location. Try again in a moment.</FieldError>
    );
  }
  return (
    <article className="grid gap-8">
      <header className="grid gap-4">
        {l.photo ? (
          <img className="aspect-video w-full rounded-lg object-cover" src={l.photo} alt={l.name} />
        ) : null}
        <div className="grid gap-1">
          <h1 className="font-semibold text-2xl">{l.name}</h1>
          {l.address ? (
            <address className="whitespace-pre-line text-muted-foreground not-italic">
              {l.address}
            </address>
          ) : null}
        </div>
        {l.mapUrl || l.phone ? (
          <div className="flex flex-wrap gap-2">
            {l.mapUrl ? (
              <Button asChild variant="outline">
                <a href={l.mapUrl} target="_blank" rel="noreferrer">
                  Open the map
                </a>
              </Button>
            ) : null}
            {l.phone ? (
              <Button asChild variant="outline">
                <a href={callUrl(l.phone)}>{`Call ${l.phone}`}</a>
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>
      {l.gettingThere ? (
        <Section title="Getting there">
          <p className="whitespace-pre-line">{l.gettingThere}</p>
        </Section>
      ) : null}
      {l.has.length ? (
        <Section title="What it has">
          <ul className="grid list-disc gap-1 pl-5 sm:grid-cols-2">
            {l.has.map((h) => (
              <li key={h.id}>{h.label}</li>
            ))}
          </ul>
        </Section>
      ) : null}
      {now.data ? <Hours now={now.data} /> : null}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </section>
  );
}

/** Whether it is open and staffed now, the usual week and the special days coming up. */
function Hours({ now }: { now: OpeningNow }) {
  const zone = now.location.timezone;
  const said = now.open.now !== null || now.staffed.now !== null;
  if (!said && !now.comingUp.length) return null;
  const word = openNowWord(now.open);
  const lines = [openLine(now.open, now.at, zone), staffedLine(now.staffed, now.at, zone)];
  return (
    <Section title="Opening hours">
      {said ? (
        <p className="flex flex-wrap items-center gap-2">
          {word ? <Badge variant="secondary">{word}</Badge> : null}
          <span>{lines.filter(Boolean).join(". ")}</span>
        </p>
      ) : null}
      <dl className="grid gap-4 sm:grid-cols-2">
        <Week title="Usually open" weekly={now.week.open} />
        <Week title="Usually staffed" weekly={now.week.staffed} />
        {now.comingUp.length ? (
          <div>
            <dt className="font-medium">Coming up</dt>
            {now.comingUp.map((day) => (
              <dd key={day.date}>
                {[day.name, specialDayDates(day.date, day.until)].filter(Boolean).join(", ")}
                {": "}
                {specialDayLine(day)}
              </dd>
            ))}
          </div>
        ) : null}
      </dl>
    </Section>
  );
}

function Week({ title, weekly }: { title: string; weekly: OpeningNow["week"]["open"] }) {
  if (!weekly?.length) return null;
  return (
    <div>
      <dt className="font-medium">{title}</dt>
      {weekLines(weekly).map((line) => (
        <dd key={line}>{line}</dd>
      ))}
    </div>
  );
}
