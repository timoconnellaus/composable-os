// One of the member's own room bookings, or a child's: when, for whom and what there is to pay,
// then Move and Cancel booking while they can. After that it says why not, and that they can still
// come. Follows the owner's drawing (.kim/mockups/gym/plans/member.html, "calendar" then a room).
import type { BookingsHooks, MyRoom } from "@composable-os/pack-bookings/client";
import {
  peopleLabel,
  pricesDiffer,
  roomFreeUntilLabel,
  roomPaidLine,
  roomSpan,
  roomTooLate,
  shortPrice,
  useBring,
  useRoomChange,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Page } from "../bookings-native-one-to-ones/page.tsx";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { type BringHooks, useBringSomeone } from "../native-guests/bring-someone.tsx";
import { Foot, WhenPart } from "./book-room.tsx";

export function MyRoomPage({
  bookings,
  one,
  forName,
  currency,
  back,
  onBack,
  onChanged,
  onStale,
  state,
  toPhone,
  said,
  guests,
}: {
  bookings: Pick<
    BookingsHooks,
    | "useRoomTimes"
    | "useCancelRoom"
    | "useMoveRoom"
    | "useGiveBirthDate"
    | "useWhatToBring"
    | "useChangeGear"
  >;
  one: MyRoom;
  /** The child it is for; nothing for the member's own. */
  forName?: string | null;
  currency: string | null;
  back: string;
  onBack: () => void;
  /** Cancelled or moved, in words: the screen it came from says so. */
  onChanged: (said: string) => void;
  /** What is shown may be out of date: read it again. */
  onStale: () => void;
  /** How it stands once it is over or called off. */
  state?: { label: string; value: string } | null;
  /** "Add to phone calendar", where the app can. */
  toPhone?: { label: string; onPress: () => void } | null;
  /** What was just done here, said for a few seconds. */
  said?: string | null;
  /** Bringing somebody to it, for the member's own (stage 181). */
  guests?: BringHooks | undefined;
}) {
  const run = useRoomChange({ useState }, bookings, one, { changed: onChanged, stale: onStale });
  const bring = useBring(
    { useState },
    bookings,
    one.state === "booked" ? { roomBookingId: one.id } : null,
    { locked: Date.parse(one.startsAt) <= Date.now(), who: forName ?? null },
  );
  const title = whereLabel(one) || t("gym.room.room");
  const guest = useBringSomeone(
    guests,
    !forName && one.state === "booked" && Date.parse(one.startsAt) > Date.now()
      ? { object: "bookings.roombooking", id: one.id }
      : null,
    title,
    onStale,
  );
  if (guest.page) return guest.page;
  if (run.birth) {
    return (
      <BirthDateStep
        asked={run.birth}
        hooks={bookings}
        back={t("gym.oneToOne.moveTo")}
        onBack={run.notNow}
        submitLabel={t("gym.oneToOne.move")}
        onGiven={() => run.moveIt()}
      />
    );
  }
  if (run.moving) {
    const { chosen } = run;
    return (
      <Page
        back={title}
        onBack={run.stopMove}
        title={t("gym.oneToOne.moveTo")}
        line={[`${one.minutes} min`, one.people > 1 ? peopleLabel(one.people) : ""]
          .filter(Boolean)
          .join(" · ")}
        problem={run.problem}
        foot={
          chosen ? (
            <Foot
              span={roomSpan(chosen, one.timeZone)}
              line={
                run.newPrice === null
                  ? ""
                  : t("gym.oneToOne.toPay", { price: shortPrice(run.newPrice, currency) })
              }
            >
              <Button
                size="large"
                label={t("gym.room.moveBooking")}
                busy={run.busy}
                onPress={() => void run.moveIt()}
              />
            </Foot>
          ) : null
        }
      >
        {run.guests ? <Text tone="muted">{run.guests}</Text> : null}
        <WhenPart run={run} prices={one.owes !== null && !one.included && pricesDiffer(run.days)} />
      </Page>
    );
  }
  const booked = one.state === "booked";
  const over = Date.parse(one.startsAt) <= Date.now();
  const facts: { label: string; value: string }[] = [
    { label: t("gym.oneToOne.for"), value: forName ?? "" },
    { label: t("gym.room.howManyCome"), value: one.people > 1 ? peopleLabel(one.people) : "" },
    { label: t("gym.oneToOne.paidWith"), value: roomPaidLine(one, currency) },
    {
      label: t("gym.oneToOne.freeToChange"),
      value: booked && one.freeUntil ? roomFreeUntilLabel(one) : "",
    },
    ...(state ? [state] : []),
  ].filter((fact) => fact.value);
  return (
    <>
      <Page
        back={back}
        onBack={onBack}
        title={title}
        line={roomSpan(one, one.timeZone)}
        problem={run.problem}
      >
        <List>
          {facts.map((fact, i) => (
            <Fact key={fact.label} label={fact.label} value={fact.value} divider={i > 0} />
          ))}
        </List>
        {booked && !one.freeUntil && !over ? <Text tone="muted">{roomTooLate(one)}</Text> : null}
        <WhatToBring bring={bring} />
        {bring.line ? <Text tone="muted">{bring.line}</Text> : null}
        {guest.rows.map((row) => (
          <Button key={row.label} quiet size="large" label={row.label} onPress={row.onPress} />
        ))}
        {toPhone ? (
          <Button quiet size="large" label={toPhone.label} onPress={toPhone.onPress} />
        ) : null}
        {said ? (
          <View accessibilityLiveRegion="polite">
            <Notice tone="done" message={said} hasAction={false} />
          </View>
        ) : null}
        {booked && one.freeUntil && one.open ? (
          <Button
            quiet
            size="large"
            label={t("gym.oneToOne.move")}
            disabled={run.busy}
            onPress={run.startMove}
          />
        ) : null}
        {booked && one.freeUntil ? (
          <Button
            destructive
            size="large"
            label={t("gym.oneToOne.cancelBooking")}
            disabled={run.busy}
            onPress={run.ask}
          />
        ) : null}
      </Page>
      <Sheet
        open={run.asking}
        title={t("gym.oneToOne.cancelThis")}
        onClose={() => {
          if (!run.busy) run.keep();
        }}
      >
        {run.asking ? (
          <View style={styles.sheet}>
            <Text>{[t("gym.room.cancelLine"), run.guests].filter(Boolean).join(" ")}</Text>
            {one.open ? (
              <Button
                size="large"
                label={t("gym.room.moveInstead")}
                disabled={run.busy}
                onPress={run.startMove}
              />
            ) : null}
            <Button
              destructive
              size="large"
              label={t("gym.oneToOne.cancelFree")}
              busy={run.busy}
              onPress={() => void run.cancelIt()}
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
