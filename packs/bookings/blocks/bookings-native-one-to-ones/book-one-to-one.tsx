// Booking a one to one on the phone, in three pages: what and with whom, a time, then what pays
// and what cancelling costs, with one press to book. Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "book-a-coach"). The run of it is the pack's (useOneToOneBooking);
// what is offered, free, covered and charged is the host's. With nothing that covers one, a member
// pays by card, on the payment provider's page or with the card they have here (stage 171, the
// native-pay block), or at the business where it allows that; or is told that nothing does.
//
// What must be agreed to first (stage 44) is asked for on the way, from "Book": the documents take
// the screen one by one, and the last one's button books.
import {
  type AgreementsHooks,
  formatClock,
  type PayInApp,
  type SigningHooks,
  signingHooksOf,
} from "@composable-os/client";
import type {
  BookingsHooks,
  CoachPageAt,
  OneToOneBooked,
  OneToOneBooking,
  OneToOneService,
} from "@composable-os/pack-bookings/client";
import {
  cancelTerms,
  cardWayWords,
  dayStrip,
  extraLabel,
  firstNameOf,
  leftAfter,
  lengthPrice,
  minutesWith,
  oneToOneNeeds,
  oneToOneTime,
  payThereLabel,
  readCardWay,
  shortPrice,
  staffLabel,
  todayIn,
  useOneToOneBooking,
  usesLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks } from "../native-agree/ask-guardian.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { SignStep } from "../native-family/sign-step.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { Choices, DayStrip } from "./choices.tsx";
import { ForTwo } from "./for-two.tsx";
import { Page } from "./page.tsx";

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
/** Which coaches have a page, and how one is drawn. */
export interface OneToOneCoaches {
  has: (id: string) => boolean;
  render: (at: CoachPageAt) => ReactNode;
}
export type OneToOneAgreements = Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>;

export function BookOneToOne({
  bookings,
  agreements,
  service,
  location = null,
  currency,
  mediaUrl,
  withStaffMember,
  coaches,
  back,
  onBack,
  onBooked,
  pay,
  onSaid,
}: {
  bookings: BookOneToOneHooks;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: OneToOneAgreements | undefined;
  service: OneToOneService;
  /** Where it would be (stage 168); null while the business has one location. */
  location?: string | null;
  currency: string | null;
  /** A picture of the business's media library, at a width. Without it there is none. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  /** Whom it is with to begin with: whose page it was opened from. */
  withStaffMember?: string | undefined;
  /** The coaches' own pages (`useCoachPages`): whoever it is with can be read about. */
  coaches?: OneToOneCoaches | null | undefined;
  /** Where the way back goes: "Book". */
  back: string;
  onBack: () => void;
  onBooked: (made: OneToOneBooked, forName: string | null) => void;
  /** Paying by card in the app. Without it nothing is paid for here. */
  pay?: PayInApp | undefined;
  /** Paid for, or its payment on the way, in words: the list says so. */
  onSaid?: ((said: string) => void) | undefined;
}) {
  const said = (words: string) => onSaid?.(words);
  const run = useOneToOneBooking(
    { useState },
    bookings,
    service,
    onBooked,
    location,
    withStaffMember,
    { offer: usePayOffer(pay), onPaid: said },
  );
  const [about, setAbout] = useState<string | null>(null);
  if (run.held && run.told && pay) {
    return (
      <PayStep
        pay={pay}
        order={{ id: run.held.orderId, minutes: run.held.minutes }}
        what={[
          {
            title: service.title,
            detail: [run.told.staffMember?.name, run.child?.name].filter(Boolean).join(" · "),
          },
          { title: oneToOneTime(run.told) },
        ]}
        start={run.held.start}
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.payBack}
        onPaid={run.paid}
        onGone={(words) => void run.payGone(words)}
        onPaying={said}
      />
    );
  }
  if (about && coaches) {
    return coaches.render({ id: about, back: service.title, onBack: () => setAbout(null) });
  }
  if (run.due) {
    return agreements ? (
      <AgreementStep
        agreements={agreements}
        documents={run.due}
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.andBook")}
        guardianLine={t("gym.app.agree.guardianLine")}
        onAgreed={() => run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        title={service.title}
        problem={t("gym.oneToOne.agreeFirst", {
          titles: run.due.map((d) => d.title).join(", "),
        })}
      />
    );
  }
  if (run.birth) {
    return (
      <BirthDateStep
        asked={run.birth}
        hooks={bookings}
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.book")}
        onGiven={() => run.confirm()}
      />
    );
  }
  if (run.sign) {
    const signing = signingHooksOf(bookings);
    return signing ? (
      <SignStep
        asked={run.sign}
        hooks={signing}
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        onSigned={() => run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.oneToOne.checkAndBook")}
        onBack={run.notNow}
        title={service.title}
        problem={run.sign.message}
      />
    );
  }
  if (run.step === "time") return <PickTime run={run} service={service} currency={currency} />;
  if (run.step === "check") return <CheckAndBook run={run} service={service} />;
  return (
    <Pick
      run={run}
      service={service}
      currency={currency}
      mediaUrl={mediaUrl}
      back={back}
      onBack={onBack}
      onCoach={coaches ? (id) => (coaches.has(id) ? () => setAbout(id) : null) : undefined}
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
  onCoach,
}: {
  run: OneToOneBooking;
  service: OneToOneService;
  currency: string | null;
  mediaUrl: ((id: string, width: number) => string) | undefined;
  back: string;
  onBack: () => void;
  /** What opens a coach's page; null when they have none. */
  onCoach?: ((id: string) => (() => void) | null) | undefined;
}) {
  const who = run.chosen ?? (run.staff.length === 1 ? run.staff[0] : undefined);
  const openCoach = who && onCoach?.(who.id);
  const [one, ...more] = service.lengths;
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
      foot={
        run.times.error ? null : (
          <Button
            size="large"
            label={t("gym.oneToOne.seeTimes")}
            busy={run.times.isPending}
            onPress={run.seeTimes}
          />
        )
      }
    >
      {service.photo && mediaUrl ? (
        <Image
          source={{ uri: mediaUrl(service.photo.media, 960) }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          alt=""
        />
      ) : null}
      {service.description ? <Text tone="muted">{service.description}</Text> : null}
      {needs ? <Text>{needs}</Text> : null}
      {run.people.length > 1 ? (
        <Choices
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
        <Choices
          tiles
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
        <PageSkeleton inPage shape="list" label="who is free" />
      ) : run.staff.length === 1 ? (
        <>
          <GroupHeading label={t("gym.bookings.coach")} hasCount={false} />
          <List>
            <Row
              title={run.staff[0]?.name ?? t("gym.oneToOne.anyoneFree")}
              detail={run.staff[0] ? staffLabel(run.staff[0], currency) : ""}
            />
          </List>
        </>
      ) : run.staff.length > 1 ? (
        <>
          <GroupHeading label={t("gym.bookings.coach")} hasCount={false} />
          <List>
            <OptionRow
              title={t("gym.oneToOne.anyoneFree")}
              hasDetail={false}
              selected={!run.chosen}
              onPress={() => run.withStaff(null)}
            />
            {run.staff.map((s) => (
              <OptionRow
                key={s.id}
                divider
                title={s.name ?? t("gym.bookings.coach")}
                hasDetail={Boolean(staffLabel(s, currency))}
                detail={staffLabel(s, currency)}
                selected={run.chosen?.id === s.id}
                onPress={() => run.withStaff(s.id)}
              />
            ))}
          </List>
        </>
      ) : null}
      {who && openCoach ? (
        <Button
          quiet
          label={t("gym.coachPage.see", { name: firstNameOf(who.name ?? "") })}
          onPress={openCoach}
        />
      ) : null}
    </Page>
  );
}

/** A strip of days over the day's times; a day with none offers the next that has one. */
function PickTime({
  run,
  service,
  currency,
}: {
  run: OneToOneBooking;
  service: OneToOneService;
  currency: string | null;
}) {
  const zone = run.times.data?.timeZone ?? null;
  const days = dayStrip({ days: run.days }, todayIn(zone), STRIP_DAYS);
  const first = run.days[0]?.date ?? null;
  // None pressed yet, and none to open on: the first day of the strip is the one shown.
  const date = run.day?.date ?? run.date ?? first ?? days[0]?.date ?? "";
  const shown = days.find((d) => d.date === date);
  const nextFree = days.find((d) => d.free && d.date > date) ?? days.find((d) => d.free);
  const times = run.days.find((d) => d.date === date)?.times ?? [];
  const extra = extraLabel(run.chosen?.extra ?? 0, currency);
  return (
    <Page
      back={service.title}
      onBack={run.back}
      title={t("gym.oneToOne.pickTime")}
      line={[minutesWith(run.length?.minutes ?? 0, run.chosen?.name), extra]
        .filter(Boolean)
        .join(" · ")}
      problem={run.problem}
    >
      {run.times.error ? (
        <CouldNotLoad onAgain={() => void run.times.refetch?.()} />
      ) : run.times.isPending ? (
        <PageSkeleton shape="list" label="the times" />
      ) : !first ? (
        <>
          <Text tone="muted">
            {run.chosen
              ? t("gym.oneToOne.noDayWith", { name: run.chosen.name ?? "" })
              : t("gym.oneToOne.noDay")}
          </Text>
          {run.chosen ? (
            <Button
              quiet
              label={t("gym.oneToOne.seeAnyone")}
              onPress={() => {
                run.withStaff(null);
              }}
            />
          ) : null}
        </>
      ) : (
        <>
          <DayStrip
            days={days}
            chosen={date}
            onChoose={run.onDay}
            noTimes={t("gym.oneToOne.noTimes")}
          />
          {times.length ? (
            <Times times={times} zone={zone} onPick={run.at} />
          ) : (
            <>
              <Text tone="muted">{t("gym.oneToOne.noTimesOn", { day: shown?.label ?? "" })}</Text>
              {nextFree ? (
                <Button
                  quiet
                  label={t("gym.oneToOne.nextFree", { day: nextFree.label })}
                  onPress={() => run.onDay(nextFree.date)}
                />
              ) : null}
            </>
          )}
        </>
      )}
    </Page>
  );
}

/** A day's start times, two across. */
export function Times({
  times,
  zone,
  onPick,
  disabled,
}: {
  times: readonly { startsAt: string }[];
  zone: string | null;
  onPick: (startsAt: string) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.times}>
      {times.map((time) => (
        <View key={time.startsAt} style={styles.time}>
          <Button
            quiet
            size="large"
            disabled={disabled}
            label={formatClock(time.startsAt, zone)}
            onPress={() => onPick(time.startsAt)}
          />
        </View>
      ))}
      {/* An odd one keeps its width. */}
      {times.length % 2 ? <View style={styles.time} /> : null}
    </View>
  );
}

/** What is about to be booked, what pays for it, and what cancelling costs. */
function CheckAndBook({ run, service }: { run: OneToOneBooking; service: OneToOneService }) {
  const { told, pay } = run;
  const page = { back: t("gym.oneToOne.pickTime"), onBack: run.back };
  const title = t("gym.oneToOne.checkAndBook");
  if (run.check.error) {
    return (
      <Page {...page} title={title}>
        <CouldNotLoad onAgain={() => void run.check.refetch?.()} />
      </Page>
    );
  }
  if (run.refused) return <Page {...page} title={title} problem={run.refused.message} />;
  if (!told) {
    return (
      <Page {...page} title={title}>
        <PageSkeleton inPage shape="record" label="the booking" />
      </Page>
    );
  }
  const holder = told.holders.find((h) => h.id === pay);
  const byCard = readCardWay(pay);
  const now = told.now?.amount ?? 0;
  // By card, what is borrowed or bought is paid for with it; any other way, at the desk.
  const bringLine = run.bring.missing ?? (byCard ? run.bring.added : run.bring.line);
  return (
    <Page
      {...page}
      title={title}
      problem={run.problem}
      foot={
        pay ? (
          <Button
            size="large"
            label={
              byCard
                ? t("gym.oneToOne.payAndBook", {
                    price: shortPrice(now + run.bring.due, told.currency),
                  })
                : run.bring.withPrice(t("gym.oneToOne.book"))
            }
            busy={run.booking}
            onPress={() => void run.confirm()}
          />
        ) : null
      }
    >
      <List>
        <Row
          title={service.title}
          detail={[
            `${run.length?.minutes ?? 0} min`,
            service.video ? t("gym.oneToOne.byVideo") : "",
            run.child ? t("gym.oneToOne.forName", { name: run.child.name }) : "",
            run.two?.on ? t("gym.oneToOne.withName", { name: run.two.who }) : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Row title={oneToOneTime(told)} detail={told.location?.name ?? ""} />
        {told.staffMember ? (
          <Row
            title={told.staffMember.name ?? t("gym.bookings.coach")}
            detail={
              // Only what is paid in money costs more with one person than another.
              pay === "there" || byCard ? extraLabel(told.staffMember.extra, told.currency) : ""
            }
          />
        ) : null}
      </List>
      {pay ? (
        <>
          <GroupHeading label={t("gym.oneToOne.payWith")} hasCount={false} />
          <List>
            {told.holders.map((h, i) => (
              <OptionRow
                key={h.id}
                divider={i > 0}
                title={h.title ?? t("gym.oneToOne.yourPass")}
                detail={[leftAfter(h), usesLine(told.uses)].filter(Boolean).join(" · ")}
                selected={pay === h.id}
                onPress={() => run.payWith(h.id)}
              />
            ))}
            {run.ways.map((way, i) => {
              const by = readCardWay(way)?.by;
              if (!by) return null;
              const words = cardWayWords(by, run.card, now, told.currency);
              return (
                <OptionRow
                  key={way}
                  divider={i > 0}
                  title={words.title}
                  detail={words.detail}
                  selected={pay === way}
                  onPress={() => run.payWith(way)}
                />
              );
            })}
            {told.there ? (
              <OptionRow
                divider={run.ways.length > 1}
                title={payThereLabel(told.staffMember)}
                detail={shortPrice(told.there.amount, told.currency)}
                selected={pay === "there"}
                onPress={() => run.payWith("there")}
              />
            ) : null}
          </List>
          <Text tone="muted">
            {cancelTerms(
              told,
              holder ? { uses: told.uses } : byCard ? { card: true } : { there: true },
            )}
          </Text>
          {told.second === null ? null : (
            <Text tone="muted">
              {[
                run.two?.who,
                t("gym.oneToOne.secondPays", { price: shortPrice(told.second, told.currency) }),
              ]
                .filter(Boolean)
                .join(" ")}
            </Text>
          )}
          <WhatToBring bring={run.bring} />
          {bringLine ? <Text tone="muted">{bringLine}</Text> : null}
        </>
      ) : (
        <NoticeCard title={t("gym.oneToOne.notCovered")} line={t("gym.oneToOne.notCoveredLine")} />
      )}
    </Page>
  );
}

export function CouldNotLoad({ onAgain }: { onAgain: () => void }) {
  return (
    <>
      <Text tone="danger" accessibilityRole="alert">
        {t("gym.oneToOne.offline")}
      </Text>
      <Button quiet label={t("gym.oneToOne.tryAgain")} onPress={onAgain} />
    </>
  );
}

const styles = StyleSheet.create({
  photo: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  times: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  time: { flexGrow: 1, flexBasis: "45%" },
});
