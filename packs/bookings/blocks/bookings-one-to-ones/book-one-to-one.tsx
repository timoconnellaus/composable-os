// Booking a one to one on the website, in three pages: what and with whom, a time, then what pays
// and what cancelling costs. The same run as the phone's (useOneToOneBooking), so both say and ask
// the same; what is offered, free, covered and charged is the host's.

import { type AgreementsHooks, type SigningHooks, signingHooksOf } from "@composable-os/client";
import type {
  BookingsHooks,
  OneToOneBooked,
  OneToOneBooking,
  OneToOneService,
} from "@composable-os/pack-bookings/client";
import {
  cancelTerms,
  dayStrip,
  extraLabel,
  leftAfter,
  lengthPrice,
  minutesWith,
  oneToOneNeeds,
  oneToOneTime,
  payThereLabel,
  shortPrice,
  staffLabel,
  todayIn,
  useOneToOneBooking,
  usesLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import {
  CouldNotLoad,
  Facts,
  Loading,
  Page,
  Rows,
  Tiles,
  Times,
} from "../bookings-one-to-one-parts/parts.tsx";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { ForTwo } from "./for-two.tsx";

/** How many days the strip shows: as far as the host is asked for times. */
const STRIP_DAYS = 28;

export type BookOneToOneHooks = Pick<
  BookingsHooks,
  | "useFamily"
  | "useOneToOneTimes"
  | "useOneToOneCheck"
  | "useBookOneToOne"
  | "useGiveBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
> &
  Partial<SigningHooks>;
export type OneToOneAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

export function BookOneToOne({
  bookings,
  agreements,
  service,
  location = null,
  currency,
  mediaUrl,
  withStaffMember,
  coachHref,
  back,
  onBack,
  onBooked,
}: {
  bookings: BookOneToOneHooks;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: OneToOneAgreements | undefined;
  service: OneToOneService;
  /** Where it would be (stage 168); null while the business has one location. */
  location?: string | null;
  currency: string | null;
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  /** Whom it is with to begin with: whose page it was opened from. */
  withStaffMember?: string | undefined;
  /** The address of a coach's own page. */
  coachHref?: ((id: string) => string | undefined) | undefined;
  /** Where the way back goes; the list of one to ones when not said. */
  back?: string | undefined;
  onBack: () => void;
  onBooked: (made: OneToOneBooked, forName: string | null) => void;
}) {
  const run = useOneToOneBooking(
    { useState },
    bookings,
    service,
    onBooked,
    location,
    withStaffMember,
  );
  if (run.due) {
    return agreements ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={run.due}
        continueLabel={t("gym.oneToOne.andBook")}
        onCancel={run.notNow}
        onAgreed={() => void run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        title={service.title}
        problem={t("gym.oneToOne.agreeFirst", { titles: run.due.map((d) => d.title).join(", ") })}
      />
    );
  }
  if (run.birth) {
    return (
      <Page
        key="birth"
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        title={service.title}
      >
        <BirthDateStep
          asked={run.birth}
          hooks={bookings}
          continueLabel={t("gym.oneToOne.book")}
          onGiven={() => void run.confirm()}
          onCancel={run.notNow}
        />
      </Page>
    );
  }
  if (run.sign) {
    const signing = signingHooksOf(bookings);
    return (
      <Page
        key="sign"
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        title={service.title}
        problem={signing ? null : run.sign.message}
      >
        {signing ? (
          <SignStep
            asked={run.sign}
            hooks={signing}
            onSigned={() => run.confirm()}
            onCancel={run.notNow}
          />
        ) : null}
      </Page>
    );
  }
  if (run.step === "time") return <PickTime key="time" run={run} service={service} />;
  if (run.step === "check")
    return <CheckAndBook key="check" run={run} service={service} coachHref={coachHref} />;
  return (
    <Pick
      key="pick"
      run={run}
      service={service}
      currency={currency}
      mediaUrl={mediaUrl}
      back={back ?? t("gym.oneToOne.title")}
      onBack={onBack}
    />
  );
}

/** Who for, how long and with whom. */
function Pick({
  run,
  service,
  currency,
  mediaUrl,
  back,
  onBack,
}: {
  run: OneToOneBooking;
  service: OneToOneService;
  currency: string | null;
  mediaUrl: ((id: string, width: number) => string) | undefined;
  back: string;
  onBack: () => void;
}) {
  const [one, ...more] = service.lengths;
  const [only, ...others] = run.staff;
  const needs = oneToOneNeeds(service, Boolean(run.child));
  return (
    <Page
      back={back}
      onBack={onBack}
      title={service.title}
      line={
        one && !more.length
          ? [`${one.minutes} min`, lengthPrice(one, Boolean(run.two?.on), currency)]
              .filter(Boolean)
              .join(" · ")
          : null
      }
    >
      {service.photo && mediaUrl ? (
        <img
          src={mediaUrl(service.photo.media, 960)}
          alt=""
          className="aspect-video w-full rounded-lg object-cover"
        />
      ) : null}
      {service.description ? <p>{service.description}</p> : null}
      {needs ? <p>{needs}</p> : null}
      {run.people.length > 1 ? (
        <Tiles
          label={t("gym.oneToOne.whoFor")}
          choices={run.people.map((p) => ({
            key: p.self ? "me" : p.personId,
            label: p.self ? t("gym.oneToOne.me") : p.name,
          }))}
          chosen={run.child?.personId ?? "me"}
          onChoose={(key) => run.who(key === "me" ? null : key)}
        />
      ) : null}
      {run.two ? <ForTwo two={run.two} /> : null}
      {more.length ? (
        <Tiles
          label={t("gym.oneToOne.howLong")}
          choices={service.lengths.map((l) => ({
            key: l.id ?? "first",
            label: `${l.minutes} min`,
            line: lengthPrice(l, Boolean(run.two?.on), currency),
          }))}
          chosen={run.length?.id ?? "first"}
          onChoose={(key) => run.howLong(key === "first" ? null : key)}
        />
      ) : null}
      {run.times.error ? (
        <CouldNotLoad onAgain={() => void run.times.refetch?.()} />
      ) : run.times.isPending ? (
        <Loading />
      ) : only && others.length ? (
        <Rows
          label={t("gym.bookings.coach")}
          choices={[
            { key: "anyone", label: t("gym.oneToOne.anyoneFree") },
            ...run.staff.map((s) => ({
              key: s.id,
              label: s.name ?? t("gym.bookings.coach"),
              line: staffLabel(s, currency),
            })),
          ]}
          chosen={run.chosen?.id ?? "anyone"}
          onChoose={(key) => run.withStaff(key === "anyone" ? null : key)}
        />
      ) : only ? (
        <Facts
          facts={[
            {
              label: t("gym.bookings.coach"),
              value: [only.name ?? "", staffLabel(only, currency)].filter(Boolean).join(" · "),
            },
          ]}
        />
      ) : null}
      {run.times.data ? (
        <Button type="button" size="touch" className="justify-self-start" onClick={run.seeTimes}>
          {t("gym.oneToOne.seeTimes")}
        </Button>
      ) : null}
    </Page>
  );
}

/** A strip of days over the day's times; a day with none offers the next that has one. */
function PickTime({ run, service }: { run: OneToOneBooking; service: OneToOneService }) {
  const zone = run.times.data?.timeZone ?? null;
  const days = dayStrip({ days: run.days }, todayIn(zone), STRIP_DAYS);
  const first = run.days[0]?.date ?? null;
  const date = run.day?.date ?? run.date ?? first ?? days[0]?.date ?? "";
  const shown = days.find((d) => d.date === date);
  const nextFree = days.find((d) => d.free && d.date > date) ?? days.find((d) => d.free);
  const times = run.days.find((d) => d.date === date)?.times ?? [];
  return (
    <Page
      back={service.title}
      onBack={run.back}
      title={t("gym.oneToOne.pickTime")}
      line={minutesWith(run.length?.minutes ?? 0, run.chosen?.name)}
      problem={run.problem}
    >
      {run.times.error ? (
        <CouldNotLoad onAgain={() => void run.times.refetch?.()} />
      ) : run.times.isPending ? (
        <Loading />
      ) : !first ? (
        <div className="grid justify-items-start gap-3">
          <p>
            {run.chosen
              ? t("gym.oneToOne.noDayWith", { name: run.chosen.name ?? "" })
              : t("gym.oneToOne.noDay")}
          </p>
          {run.chosen ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => run.withStaff(null)}
            >
              {t("gym.oneToOne.seeAnyone")}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={2}
            className="w-full overflow-x-auto p-1"
            aria-label={t("gym.oneToOne.day")}
            value={date}
            onValueChange={(next) => next && run.onDay(next)}
          >
            {days.map((d) => (
              <ToggleGroupItem
                key={d.date}
                value={d.date}
                aria-label={d.free ? d.label : `${d.label}, ${t("gym.oneToOne.noTimes")}`}
                className={`h-auto min-h-11 min-w-13 flex-col gap-0 py-1.5 data-[state=on]:border-primary ${d.free ? "" : "text-muted-foreground"}`}
              >
                <span className="font-normal text-xs">{d.weekday}</span>
                {d.day}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {times.length ? (
            <Times times={times} zone={zone} onPick={run.at} label={shown?.label ?? ""} />
          ) : (
            <div className="grid justify-items-start gap-3">
              <p>{t("gym.oneToOne.noTimesOn", { day: shown?.label ?? "" })}</p>
              {nextFree ? (
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  onClick={() => run.onDay(nextFree.date)}
                >
                  {t("gym.oneToOne.nextFree", { day: nextFree.label })}
                </Button>
              ) : null}
            </div>
          )}
        </>
      )}
    </Page>
  );
}

/** What is about to be booked, what pays for it, and what cancelling costs. */
function CheckAndBook({
  run,
  service,
  coachHref,
}: {
  run: OneToOneBooking;
  service: OneToOneService;
  coachHref: ((id: string) => string | undefined) | undefined;
}) {
  const { told, pay } = run;
  const page = {
    back: t("gym.oneToOne.pickTime"),
    onBack: run.back,
    title: t("gym.oneToOne.checkAndBook"),
  };
  if (run.check.error) {
    return (
      <Page {...page}>
        <CouldNotLoad onAgain={() => void run.check.refetch?.()} />
      </Page>
    );
  }
  if (run.refused) return <Page {...page} problem={run.refused.message} />;
  if (!told) {
    return (
      <Page {...page}>
        <Loading />
      </Page>
    );
  }
  const holder = told.holders.find((h) => h.id === pay);
  return (
    <Page {...page}>
      <Facts
        facts={[
          {
            label: service.title,
            value: [
              `${run.length?.minutes ?? 0} min`,
              service.video ? t("gym.oneToOne.byVideo") : "",
            ]
              .filter(Boolean)
              .join(" · "),
          },
          { label: t("gym.oneToOne.for"), value: run.child?.name ?? "" },
          { label: t("gym.oneToOne.secondLabel"), value: run.two?.on ? run.two.who : "" },
          { label: t("gym.oneToOne.when"), value: oneToOneTime(told) },
          { label: t("gym.bookings.where"), value: told.location?.name ?? "" },
          {
            label: t("gym.bookings.coach"),
            value: [
              told.staffMember?.name ?? "",
              // Only what is paid in money costs more with one person than another.
              pay === "there" ? extraLabel(told.staffMember?.extra ?? 0, told.currency) : "",
            ]
              .filter(Boolean)
              .join(" · "),
            href: told.staffMember ? coachHref?.(told.staffMember.id) : undefined,
          },
        ]}
      />
      {pay ? (
        <>
          <Rows
            label={t("gym.oneToOne.payWith")}
            choices={[
              ...told.holders.map((h) => ({
                key: h.id,
                label: h.title ?? t("gym.oneToOne.yourPass"),
                line: [leftAfter(h), usesLine(told.uses)].filter(Boolean).join(" · "),
              })),
              ...(told.there
                ? [
                    {
                      key: "there",
                      label: payThereLabel(told.staffMember),
                      line: shortPrice(told.there.amount, told.currency),
                    },
                  ]
                : []),
            ]}
            chosen={pay}
            onChoose={run.payWith}
          />
          <p className="text-muted-foreground text-sm">
            {cancelTerms(told, holder ? { uses: told.uses } : { there: true })}
          </p>
          {told.second === null ? null : (
            <p className="text-muted-foreground text-sm">
              {[
                run.two?.who,
                t("gym.oneToOne.secondPays", { price: shortPrice(told.second, told.currency) }),
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          )}
          <WhatToBring bring={run.bring} />
          {(run.bring.missing ?? run.bring.line) ? (
            <p className="text-muted-foreground text-sm">{run.bring.missing ?? run.bring.line}</p>
          ) : null}
          {run.problem ? <FieldError>{run.problem}</FieldError> : null}
          <Button
            type="button"
            size="touch"
            className="justify-self-start"
            disabled={run.booking}
            onClick={() => void run.confirm()}
          >
            {run.bring.withPrice(t("gym.oneToOne.book"))}
          </Button>
        </>
      ) : (
        <div className="grid gap-1 rounded-md border p-4">
          <p className="font-medium">{t("gym.oneToOne.notCovered")}</p>
          <p className="text-muted-foreground text-sm">{t("gym.oneToOne.notCoveredLine")}</p>
        </div>
      )}
    </Page>
  );
}
