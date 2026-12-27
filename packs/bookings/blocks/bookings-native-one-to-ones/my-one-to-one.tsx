// One of the member's own one to ones, or a child's: when, with whom and what paid, then Move and
// Cancel booking. Follows the owner's drawing (.kim/mockups/gym/coaching/, "cancel-late"): a
// cancel is asked about in a sheet that says what it costs now, and while moving is still free
// that is offered first. Whether either is free is the host's answer, asked at the press.
import type { BookingsHooks, Coaching, MyOneToOne } from "@composable-os/pack-bookings/client";
import {
  cancelLabel,
  cancelMore,
  cancelTitle,
  coverWords,
  dayHeading,
  freeUntilLabel,
  minutesWith,
  oneToOneTime,
  paidLine,
  secondLine,
  useBring,
  useOneToOneChange,
  videoLinkLine,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Fragment, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { CouldNotLoad, Times } from "./book-one-to-one.tsx";
import { DifferentCoach } from "./coaching.tsx";
import { Page } from "./page.tsx";

export function MyOneToOnePage({
  bookings,
  one,
  forName,
  currency,
  coaching,
  back,
  onBack,
  onChanged,
  onStale,
  state,
  toPhone,
  said,
}: {
  bookings: Pick<
    BookingsHooks,
    | "useOneToOneTimes"
    | "useCancelOneToOne"
    | "useMoveOneToOne"
    | "useGiveBirthDate"
    | "useWhatToBring"
    | "useChangeGear"
  >;
  one: MyOneToOne;
  /** The child it is for; nothing for the member's own. */
  forName?: string | null;
  currency: string | null;
  /** What they have standing: a different coach is asked for here. */
  coaching: Coaching;
  back: string;
  onBack: () => void;
  /** Cancelled or moved, in words: the screen it came from says so. */
  onChanged: (said: string) => void;
  /** What is shown may be out of date: read it again. */
  onStale: () => void;
  /** How it stands once it is over or called off: "Came", "Cancelled". */
  state?: { label: string; value: string } | null;
  /** "Add to phone calendar", where the app can. */
  toPhone?: { label: string; onPress: () => void } | null;
  /** What was just done here, said for a few seconds. */
  said?: string | null;
}) {
  const run = useOneToOneChange({ useState }, bookings, one, {
    changed: onChanged,
    stale: onStale,
  });
  const bring = useBring(
    { useState },
    bookings,
    one.state === "booked" ? { appointmentId: one.id } : null,
    { locked: Date.parse(one.startsAt ?? "") <= Date.now(), who: forName ?? null },
  );
  const title = one.title ?? t("gym.oneToOne.one");
  const { birth } = run;
  if (birth) {
    return (
      <BirthDateStep
        asked={birth}
        hooks={bookings}
        back={t("gym.oneToOne.moveTo")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.move")}
        onGiven={() => run.moveTo(birth.startsAt)}
      />
    );
  }
  if (run.moving) {
    const days = run.times.data?.days ?? [];
    return (
      <Page
        back={title}
        onBack={run.stopMove}
        title={t("gym.oneToOne.moveTo")}
        line={minutesWith(one.minutes, one.staffMember?.name)}
        problem={run.problem}
      >
        {run.times.error ? (
          <CouldNotLoad onAgain={() => void run.times.refetch?.()} />
        ) : run.times.isPending ? (
          <PageSkeleton shape="list" label="the times" />
        ) : days.length ? (
          days.map((day) => (
            <Fragment key={day.date}>
              <GroupHeading label={dayHeading(day.date, one.timeZone)} hasCount={false} />
              <Times
                times={day.times}
                zone={one.timeZone}
                disabled={run.busy}
                onPick={(at) => void run.moveTo(at)}
              />
            </Fragment>
          ))
        ) : (
          <Text tone="muted">
            {t("gym.oneToOne.noDayWith", { name: one.staffMember?.name ?? "" })}
          </Text>
        )}
      </Page>
    );
  }
  const booked = one.state === "booked";
  const cover = booked ? coverWords(one) : "";
  const linkWords = booked ? videoLinkLine(one) : "";
  const facts: { label: string; value: string }[] = [
    { label: t("gym.bookings.coach"), value: one.staffMember?.name ?? "" },
    { label: t("gym.oneToOne.for"), value: forName ?? "" },
    { label: t("gym.oneToOne.secondLabel"), value: secondLine(one, currency) },
    { label: t("gym.bookings.where"), value: one.video ? "" : whereLabel(one) },
    { label: t("gym.oneToOne.paidWith"), value: paidLine(one, currency) },
    { label: t("gym.oneToOne.freeToChange"), value: one.freeUntil ? freeUntilLabel(one) : "" },
    ...(state ? [state] : []),
  ].filter((fact) => fact.value);
  const link = one.videoLink;
  const asked = run.asked;
  return (
    <>
      <Page
        back={back}
        onBack={onBack}
        title={title}
        line={oneToOneTime(one)}
        problem={run.problem}
      >
        {cover ? <Banner tone="attention" message={cover} /> : null}
        <List>
          {facts.map((fact, i) => (
            <Fact key={fact.label} label={fact.label} value={fact.value} divider={i > 0} />
          ))}
        </List>
        {booked && !cover && !one.freeUntil ? (
          <Text tone="muted">{t("gym.oneToOne.notFree")}</Text>
        ) : null}
        {linkWords ? <Text tone="muted">{linkWords}</Text> : null}
        <WhatToBring bring={bring} />
        {bring.line ? <Text tone="muted">{bring.line}</Text> : null}
        {link ? (
          <Button
            size="large"
            label={t("gym.oneToOne.joinVideo")}
            onPress={() => void Linking.openURL(link)}
          />
        ) : null}
        {toPhone ? (
          <Button quiet size="large" label={toPhone.label} onPress={toPhone.onPress} />
        ) : null}
        {said ? (
          <View accessibilityLiveRegion="polite">
            <Notice tone="done" message={said} hasAction={false} />
          </View>
        ) : null}
        {booked && one.moveUntil ? (
          <Button
            quiet
            size="large"
            label={t("gym.oneToOne.move")}
            disabled={run.busy}
            onPress={run.startMove}
          />
        ) : null}
        {booked ? (
          <Button
            destructive
            size="large"
            label={t("gym.oneToOne.cancelBooking")}
            busy={run.busy && !asked}
            onPress={() => void run.askCancel()}
          />
        ) : null}
        {booked ? <DifferentCoach bookings={bookings} coaching={coaching} one={one} /> : null}
      </Page>
      <Sheet
        open={Boolean(asked)}
        title={cancelTitle(one)}
        onClose={() => {
          if (!run.busy) run.keep();
        }}
      >
        {asked ? (
          <View style={styles.sheet}>
            <Text>{asked.message}</Text>
            {cancelMore(asked, one.timeZone) ? (
              <Text tone="muted">{cancelMore(asked, one.timeZone)}</Text>
            ) : null}
            {asked.moveUntil === null ? null : (
              <Button
                size="large"
                label={t("gym.oneToOne.moveFree")}
                disabled={run.busy}
                onPress={run.startMove}
              />
            )}
            <Button
              destructive
              size="large"
              label={cancelLabel(asked)}
              busy={run.busy}
              onPress={() => void run.confirmCancel()}
            />
            <Button
              quiet
              size="large"
              label={t("gym.oneToOne.keepIt")}
              disabled={run.busy}
              onPress={run.keep}
            />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: theme.space.sm + 2, paddingTop: theme.space.sm },
});
