// A coach's page on a business's website: their photo and words, what they teach and when, their
// next classes, the certificates they chose to show, and a one to one with them. The same page as
// the phone app's (.kim/mockups/gym/coach-pages/, `team-5`), from the same answer.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import {
  bookedWith,
  comingLabel,
  firstNameOf,
  initialsOf,
  teachesLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useId, useState } from "react";
import { CouldNotLoad, Loading, Page } from "../bookings-one-to-one-parts/parts.tsx";
import {
  BookOneToOne,
  type BookOneToOneHooks,
  type OneToOneAgreements,
} from "../bookings-one-to-ones/book-one-to-one.tsx";
import { Avatar, AvatarFallback, AvatarImage } from "../ui-avatar/avatar.tsx";
import { Button } from "../ui-button/button.tsx";

export interface CoachPageProps {
  bookings: BookOneToOneHooks & Pick<BookingsHooks, "useCoachPage" | "useOneToOnes">;
  /** For what must be agreed to before booking one to one. */
  agreements?: OneToOneAgreements | undefined;
  /** A picture of the business's media library, at a width. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
}

export function CoachPageView({
  bookings,
  agreements,
  mediaUrl,
  id,
  back,
  onBack,
}: CoachPageProps & { id: string; back: string; onBack: () => void }) {
  const read = bookings.useCoachPage(id);
  const offered = bookings.useOneToOnes();
  const [booking, setBooking] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const coach = read.data?.page;

  const service = offered.data?.services.find((s) => s.id === booking);
  if (coach && service) {
    return (
      <BookOneToOne
        key={service.id}
        bookings={bookings}
        agreements={agreements}
        service={service}
        currency={offered.data?.currency ?? null}
        mediaUrl={mediaUrl}
        withStaffMember={coach.id}
        back={coach.name}
        onBack={() => setBooking(null)}
        onBooked={(made, forName) => {
          setBooking(null);
          setNotice(bookedWith(made, forName));
          void read.refetch?.();
        }}
      />
    );
  }

  if (!coach) {
    return read.data ? (
      <Page
        key="gone"
        back={back}
        onBack={onBack}
        title={t("gym.coachPage.gone")}
        line={t("gym.coachPage.goneLine")}
      />
    ) : (
      <Page key="loading" back={back} onBack={onBack} title={t("gym.coachPage.title")}>
        {read.error ? <CouldNotLoad onAgain={() => void read.refetch?.()} /> : <Loading />}
      </Page>
    );
  }

  return (
    <Page key="coach" back={back} onBack={onBack} title={coach.name}>
      {notice ? (
        <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
          {notice}
        </p>
      ) : null}
      <Face name={coach.name} photo={coach.photo} className="size-23 justify-self-center" />
      {coach.words ? <p className="whitespace-pre-line">{coach.words}</p> : null}
      <Lines
        label={t("gym.coachPage.teaches")}
        lines={coach.teaches.map((kind) => ({ title: kind.title, line: teachesLine(kind) }))}
      />
      <Lines
        label={t("gym.coachPage.nextClasses")}
        lines={coach.next.map((klass) => ({ title: comingLabel(klass), line: klass.title }))}
      />
      <Lines
        label={t("gym.coachPage.certificates")}
        lines={coach.certificates.map((name) => ({ title: name }))}
      />
      <OneToOnesWith
        coach={coach}
        ready={Boolean(offered.data)}
        onBook={(serviceId) => {
          setNotice(null);
          setBooking(serviceId);
        }}
      />
    </Page>
  );
}

/** One thing to book is one button; several are each named. */
function OneToOnesWith({
  coach,
  ready,
  onBook,
}: {
  coach: { name: string; oneToOnes: readonly { serviceId: string; title: string }[] };
  ready: boolean;
  onBook: (serviceId: string) => void;
}) {
  const [only, ...others] = coach.oneToOnes;
  if (!only) return null;
  if (!others.length) {
    return (
      <Button
        type="button"
        size="touch"
        className="justify-self-start"
        disabled={!ready}
        onClick={() => onBook(only.serviceId)}
      >
        {t("gym.coachPage.bookWith", { name: firstNameOf(coach.name) })}
      </Button>
    );
  }
  return (
    <Titled label={t("gym.coachPage.oneToOnes")}>
      <div className="flex flex-wrap gap-2">
        {coach.oneToOnes.map((one) => (
          <Button
            key={one.serviceId}
            type="button"
            variant="outline"
            size="touch"
            disabled={!ready}
            onClick={() => onBook(one.serviceId)}
          >
            {one.title}
          </Button>
        ))}
      </div>
    </Titled>
  );
}

function Titled({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="grid gap-2" aria-labelledby={id}>
      <h3 id={id} className="font-semibold text-base">
        {label}
      </h3>
      {children}
    </section>
  );
}

function Lines({
  label,
  lines,
}: {
  label: string;
  lines: readonly { title: string; line?: string }[];
}) {
  if (!lines.length) return null;
  return (
    <Titled label={label}>
      <ul className="divide-y rounded-md border">
        {lines.map((line) => (
          <li key={`${line.title} ${line.line ?? ""}`} className="px-4 py-3 text-sm">
            <p className="font-medium">{line.title}</p>
            {line.line ? <p className="text-muted-foreground">{line.line}</p> : null}
          </li>
        ))}
      </ul>
    </Titled>
  );
}

/** Their photo in a round, or their initials while there is none or it does not load. */
export function Face({
  name,
  photo,
  className,
}: {
  name: string;
  photo: string | null;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {photo ? <AvatarImage src={photo} alt="" className="object-cover" /> : null}
      <AvatarFallback aria-hidden>{initialsOf(name)}</AvatarFallback>
    </Avatar>
  );
}
