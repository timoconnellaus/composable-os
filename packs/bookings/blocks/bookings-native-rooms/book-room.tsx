// Booking a room on the phone: who for, how many, how long, a day and a time on one page, then what
// pays and until when it can be changed, with one press to book. Follows the owner's drawing
// (.kim/mockups/gym/plans/member.html, "room"). The run of it is the pack's (useRoomBooking); what
// is free, covered and charged is the host's. Someone who must pay does so by card, on the
// payment provider's page or with the card they have here (stage 171, the native-pay block), or
// at the business where it allows that.
//
// What must be agreed to first (stage 44) is asked for on the way, from "Book".
import { type PayInApp, type SigningHooks, signingHooksOf } from "@composable-os/client";
import type {
  BookableRoom,
  BookingsHooks,
  RoomBooked,
  RoomBooking,
} from "@composable-os/pack-bookings/client";
import {
  cardWayWords,
  dayStrip,
  extrasLine,
  oneToOneNeeds,
  peopleLabel,
  pricesDiffer,
  readCardWay,
  roomCostLine,
  roomLine,
  roomSpan,
  roomsLeft,
  roomTerms,
  shortPrice,
  todayIn,
  useRoomBooking,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import {
  CouldNotLoad,
  type OneToOneAgreements,
} from "../bookings-native-one-to-ones/book-one-to-one.tsx";
import { Choices, DayStrip } from "../bookings-native-one-to-ones/choices.tsx";
import { Page } from "../bookings-native-one-to-ones/page.tsx";
import { AdultStep } from "../bookings-native-parts/adult-step.tsx";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Stepper } from "../native-base/stepper.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { SignStep } from "../native-family/sign-step.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { RoomTimes } from "./room-times.tsx";

export type BookRoomHooks = Pick<
  BookingsHooks,
  | "useFamily"
  | "useRoomTimes"
  | "useRoomCheck"
  | "useBookRoom"
  | "useGiveBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
> &
  Partial<SigningHooks>;

export function BookRoom({
  bookings,
  agreements,
  room,
  mediaUrl,
  back,
  onBack,
  onBooked,
  pay,
  onSaid,
}: {
  bookings: BookRoomHooks;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: OneToOneAgreements | undefined;
  room: BookableRoom;
  /** A picture of the business's media library, at a width. Without it there is none. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  back: string;
  onBack: () => void;
  onBooked: (made: RoomBooked, forName: string | null) => void;
  /** Paying by card in the app. Without it nothing is paid for here. */
  pay?: PayInApp | undefined;
  /** Paid for, or its payment on the way, in words: the list says so. */
  onSaid?: ((said: string) => void) | undefined;
}) {
  const said = (words: string) => onSaid?.(words);
  const run = useRoomBooking({ useState }, bookings, room, onBooked, {
    offer: usePayOffer(pay),
    onPaid: said,
  });
  if (run.held && run.told && pay) {
    return (
      <PayStep
        pay={pay}
        order={{ id: run.held.orderId, minutes: run.held.minutes }}
        what={[
          { title: room.name, detail: run.child?.name ?? "" },
          { title: roomSpan(run.told, run.told.timeZone) },
        ]}
        start={run.held.start}
        back={t("gym.room.checkAndBook")}
        onBack={run.payBack}
        onPaid={run.paid}
        onGone={run.payGone}
        onPaying={said}
      />
    );
  }
  if (run.due) {
    return agreements ? (
      <AgreementStep
        agreements={agreements}
        documents={run.due}
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.andBook")}
        guardianLine={t("gym.app.agree.guardianLine")}
        onAgreed={() => run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        title={room.name}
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
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.book")}
        onGiven={() => run.confirm()}
      />
    );
  }
  if (run.adult) {
    return (
      <AdultStep
        key={run.adult.reason}
        asked={run.adult}
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.book")}
        onAnswer={(answer) => run.confirm(answer)}
      />
    );
  }
  if (run.sign) {
    const signing = signingHooksOf(bookings);
    return signing ? (
      <SignStep
        asked={run.sign}
        hooks={signing}
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        onSigned={() => run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        title={room.name}
        problem={run.sign.message}
      />
    );
  }
  if (run.step === "check" && run.chosen) return <CheckAndBook run={run} room={room} />;
  return <Pick run={run} room={room} mediaUrl={mediaUrl} back={back} onBack={onBack} />;
}

/** Who for, how many, how long and when, all on the room's own page. */
function Pick({
  run,
  room,
  mediaUrl,
  back,
  onBack,
}: {
  run: RoomBooking;
  room: BookableRoom;
  mediaUrl: ((id: string, width: number) => string) | undefined;
  back: string;
  onBack: () => void;
}) {
  const zone = run.times.data?.timeZone ?? null;
  const { chosen, told } = run;
  /** What somebody needs first, and what to do without it (stage 157). */
  const needs = oneToOneNeeds(room, Boolean(run.child));
  return (
    <Page
      back={back}
      onBack={onBack}
      title={room.name}
      line={roomLine(room)}
      problem={run.problem}
      foot={
        chosen ? (
          <Foot
            span={roomSpan(chosen, zone)}
            line={run.refused?.message ?? (told ? roomCostLine(told, run.people) : "")}
          >
            <Button
              size="large"
              label={t("gym.room.checkAndBook")}
              disabled={Boolean(run.refused)}
              onPress={run.toCheck}
            />
          </Foot>
        ) : null
      }
    >
      {room.photo && mediaUrl ? (
        <Image
          source={{ uri: mediaUrl(room.photo.media, 960) }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          alt=""
        />
      ) : null}
      {room.about ? <Text tone="muted">{room.about}</Text> : null}
      {needs ? <Text>{needs}</Text> : null}
      {run.everyone.length > 1 ? (
        <Choices
          label={t("gym.oneToOne.whoFor")}
          choices={run.everyone.map((p) => ({
            key: p.self ? "me" : p.personId,
            label: p.self ? t("gym.oneToOne.me") : p.name,
          }))}
          chosen={run.child?.personId ?? "me"}
          onChoose={(key) => run.who(key === "me" ? null : key)}
        />
      ) : null}
      {run.most > 1 ? (
        <View style={styles.people}>
          <Text size="body" weight="semibold">
            {t("gym.room.howMany")}
          </Text>
          <View style={styles.count}>
            <Stepper
              label={t("gym.room.howMany")}
              value={run.people}
              min={1}
              max={run.most}
              text={run.child ? String(run.people) : peopleLabel(run.people)}
              onChange={run.howMany}
            />
            {run.people >= run.most ? (
              <Text tone="muted">{t("gym.room.fits", { count: run.most })}</Text>
            ) : null}
          </View>
        </View>
      ) : null}
      {room.lengths.length > 1 ? (
        <Choices
          tiles
          label={t("gym.oneToOne.howLong")}
          choices={room.lengths.map((l) => ({ key: l.id, label: `${l.minutes} min` }))}
          chosen={run.length?.id ?? ""}
          onChoose={run.howLong}
        />
      ) : null}
      <WhenPart run={run} prices={pricesDiffer(run.days) && !room.included} />
    </Page>
  );
}

/** The days over the chosen day's times: booking one, and moving one (my-room.tsx). */
export function WhenPart({
  run,
  prices,
}: {
  run: Pick<
    RoomBooking,
    "times" | "days" | "date" | "today" | "limited" | "next" | "onDay" | "at"
  > & {
    chosen: { startsAt: string } | null;
  };
  prices: boolean;
}) {
  const { times } = run;
  if (times.error) return <CouldNotLoad onAgain={() => void times.refetch?.()} />;
  if (!times.data) return <PageSkeleton shape="list" label="the times" />;
  const zone = times.data.timeZone;
  const last = times.data.days.at(-1)?.date;
  if (!last) return <Text tone="muted">{t("gym.oneToOne.noDay")}</Text>;
  // Four weeks are asked for; the strip ends where the room can last be booked.
  const all = dayStrip({ days: run.days }, todayIn(zone), 28);
  const days = all.slice(0, Math.max(7, all.findIndex((d) => d.date === last) + 1));
  const shown = days.find((d) => d.date === run.date);
  const next = run.next && days.find((d) => d.date === run.next?.date);
  return (
    <>
      <DayStrip
        days={days}
        chosen={run.date}
        onChoose={run.onDay}
        noTimes={t("gym.oneToOne.noTimes")}
      />
      {run.today.length ? (
        <RoomTimes
          times={run.today}
          zone={zone}
          chosen={run.chosen?.startsAt ?? null}
          onChoose={run.at}
          prices={prices}
          currency={times.data.currency}
        />
      ) : (
        <>
          <Text tone="muted">
            {run.limited || t("gym.oneToOne.noTimesOn", { day: shown?.label ?? "" })}
          </Text>
          {next && next.date !== run.date ? (
            <Button
              quiet
              label={t("gym.oneToOne.nextFree", { day: next.label })}
              onPress={() => run.onDay(next.date)}
            />
          ) : null}
        </>
      )}
    </>
  );
}

/** Over the press along the foot: the time chosen and what it costs. */
export function Foot({
  span,
  line,
  children,
}: {
  span: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <>
      <View style={styles.foot} accessibilityLiveRegion="polite">
        <Text style={styles.span}>{span}</Text>
        {line ? <Text tone="muted">{line}</Text> : null}
      </View>
      {children}
    </>
  );
}

/** What is about to be booked, what pays for it, and until when it can be changed. */
function CheckAndBook({ run, room }: { run: RoomBooking; room: BookableRoom }) {
  const { told, pay } = run;
  const page = {
    back: room.name,
    onBack: run.back,
    title: t("gym.room.checkAndBook"),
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
        <PageSkeleton inPage shape="record" label="the booking" />
      </Page>
    );
  }
  const extras = extrasLine(told.extras, run.people, told.currency);
  const byCard = readCardWay(pay);
  const cardPays = (holderId: string | null) => (holderId ? told.extras : (told.alone ?? 0));
  // By card, what is borrowed or bought is paid for with it; any other way, at the desk.
  const bringLine = run.bring.missing ?? (byCard ? run.bring.added : run.bring.line);
  /** What each way to pay says: a plan, a card with or without one, or at the business. */
  function wayWords(way: string): { title: string; detail: string } {
    if (!told) return { title: "", detail: "" };
    const card = readCardWay(way);
    const holder = told.holders.find((h) => h.id === (card ? card.holderId : way));
    const free = holder
      ? t("gym.room.freeWith", { plan: holder.title ?? t("gym.room.yourPlan") })
      : "";
    if (card) {
      const words = cardWayWords(card.by, run.card, cardPays(card.holderId), told.currency);
      return holder
        ? { title: free, detail: [extras, words.detail].filter(Boolean).join(" · ") }
        : words;
    }
    if (holder) {
      // The extra people are paid for by card on the row above, or when they come on this one.
      const there = told.extras === 0 ? "" : t("gym.oneToOne.payThere");
      return {
        title: free,
        detail: [roomsLeft(holder), extras, there].filter(Boolean).join(" · "),
      };
    }
    return told.alone === 0
      ? { title: t("gym.room.noCost"), detail: "" }
      : { title: t("gym.oneToOne.payThere"), detail: shortPrice(told.alone, told.currency) };
  }
  return (
    <Page
      {...page}
      problem={run.problem}
      foot={
        pay ? (
          <Button
            size="large"
            label={
              byCard
                ? t("gym.oneToOne.payAndBook", {
                    price: shortPrice(cardPays(byCard.holderId) + run.bring.due, told.currency),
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
          title={room.name}
          detail={[
            `${run.length?.minutes ?? 0} min`,
            run.people > 1 ? peopleLabel(run.people) : "",
            run.child ? t("gym.oneToOne.forName", { name: run.child.name }) : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Row title={roomSpan(told, told.timeZone)} />
      </List>
      {told.usedUp ? <Text tone="muted">{t("gym.room.usedUp", { plan: told.usedUp })}</Text> : null}
      {pay ? (
        <>
          <GroupHeading label={t("gym.oneToOne.paidWith")} hasCount={false} />
          <List>
            {run.ways.map((way, i) => {
              const words = wayWords(way);
              return (
                <OptionRow
                  key={way}
                  divider={i > 0}
                  title={words.title}
                  hasDetail={Boolean(words.detail)}
                  detail={words.detail}
                  selected={pay === way}
                  onPress={() => run.payWith(way)}
                />
              );
            })}
          </List>
          <Text tone="muted">{roomTerms(told)}</Text>
          <WhatToBring bring={run.bring} />
          {bringLine ? <Text tone="muted">{bringLine}</Text> : null}
        </>
      ) : (
        <NoticeCard title={t("gym.room.notCovered")} line={t("gym.room.notCoveredLine")} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  photo: {
    width: "100%",
    aspectRatio: 3,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  people: { gap: theme.space.sm },
  count: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: theme.space.md },
  foot: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    columnGap: theme.space.md,
    rowGap: theme.space.xs,
  },
  span: { fontWeight: "600" },
});
