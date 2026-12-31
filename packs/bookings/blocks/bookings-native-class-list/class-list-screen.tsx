// The coach's class list in the gym's app (stage 31a step 9, decision 10): today's classes, and
// for the one picked, who is booked, ticked, not come and waiting, with a button to tick each
// name, untick it, or mark them as not come. For a staff account holding the Bookings coach role
// (its role client, never the staff client): the role reaches today's classes only, and no money,
// no other people, no booking or cancelling. When the list opens, whether a name can be marked
// and who marked it first when two coaches tick at once are the host's answers, shown as they
// come. Nothing here shows what anyone paid with. A tick works with no signal: it is kept in the
// app's own storage, with no name, and sent when there is one (stage 173).
import { formatClock, say as inWords } from "@composable-os/client";
import type {
  BookingsHooks,
  MarkResult,
  OnRoll,
  RollDevice,
} from "@composable-os/pack-bookings/client";
import {
  checkIdLabel,
  classTime,
  gearToHandOver,
  guestOfLabel,
  missingLabel,
  noPhotosLabel,
  toSignLabel,
  useRoll,
  visitsLabel,
  withAdultLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useDay"
  | "useRoster"
  | "useMarkAttended"
  | "useUndoAttended"
  | "useMarkNoShow"
  | "useLetBackIn"
  | "useCareOf"
>;

const STATE_LABEL: Record<string, string> = {
  booked: "Booked",
  attended: "Came",
  no_show: "Did not come",
  no_show_excused: "Did not come",
  waiting: "Waiting",
  get given_away() {
    return t("gym.roll.away");
  },
  get no_show_given() {
    return t("gym.roll.noShow");
  },
};

/** What staff want to know as somebody walks in: "First time · Birthday". */
const marksOf = ({ marks, group }: OnRoll) =>
  [
    group,
    marks.firstTime ? t("gym.roll.firstTime") : null,
    marks.birthday ? t("gym.roll.birthday") : null,
    visitsLabel(marks.visits),
    marks.owes ? t("gym.roll.owes") : null,
  ].filter(Boolean);

/**
 * `date` is today's date where the gym is (YYYY-MM-DD) and `timeZone` the gym's zone: the app
 * passes them; which classes a coach may see is the host's (its role's today).
 */
export function ClassListScreen({
  bookings,
  date,
  timeZone,
  device,
}: {
  bookings: Hooks;
  date: string;
  timeZone: string;
  /** Where the app keeps ticks made with no signal; without it they last while this is open. */
  device?: RollDevice;
}) {
  const day = bookings.useDay({ date, timeZone });
  const [classId, setClassId] = useState<string | null>(null);
  if (classId) {
    return (
      <ClassRoster
        bookings={bookings}
        classId={classId}
        device={device}
        onBack={() => setClassId(null)}
      />
    );
  }
  return (
    <Screen title="Today's classes">
      {day.isPending ? <PageSkeleton shape="list" label="the classes" /> : null}
      {day.error ? <Text accessibilityRole="alert">We could not load today's classes.</Text> : null}
      {day.data ? (
        <List empty="No classes today.">
          {day.data.classes.map((klass) => (
            <Row
              key={klass.id}
              title={klass.title ?? "Class"}
              detail={[
                classTime(klass),
                klass.room,
                `${klass.booked} booked of ${klass.places ?? "unlimited"}`,
                klass.state === "cancelled" ? "Cancelled" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              onPress={() => setClassId(klass.id)}
            />
          ))}
        </List>
      ) : null}
    </Screen>
  );
}

function ClassRoster({
  bookings,
  classId,
  device,
  onBack,
}: {
  bookings: Omit<Hooks, "useDay">;
  classId: string;
  device: RollDevice | undefined;
  onBack: () => void;
}) {
  const roll = useRoll({ useState, useEffect, useRef }, bookings, classId, device);
  const { list, message, setMessage } = roll;
  const noShow = bookings.useMarkNoShow();
  const letBackIn = bookings.useLetBackIn();
  const care = bookings.useCareOf();
  // Whose contact is open. One press asks the host (which records who read whose) and calls.
  const [calling, setCalling] = useState<string | null>(null);
  const call = async (personId: string) => {
    setMessage(null);
    setCalling(personId);
    care.reset?.();
    try {
      const { contact } = await care.mutateAsync({ classId, personId });
      if (contact) await Linking.openURL(telOf(contact.phone));
    } catch {
      setMessage(t("gym.care.notLoaded"));
    }
  };
  const say = async (done: Promise<Pick<MarkResult, "message">>) => {
    setMessage(null);
    try {
      setMessage((await done).message);
    } catch {
      setMessage(t("gym.roll.notDone"));
    }
    await list.refetch?.();
  };
  const busy = noShow.isPending || letBackIn.isPending;
  const klass = list.data?.class;
  return (
    <Screen title={list.data?.class.title ?? "Class list"}>
      <Button label="Back to today's classes" quiet onPress={onBack} />
      {list.isPending ? <PageSkeleton shape="list" label="the list" /> : null}
      {/* With no signal the list as it was last read stays: the ticks are made on it. */}
      {list.error && !list.data ? (
        <Text accessibilityRole="alert">We could not load the list.</Text>
      ) : null}
      {roll.waiting ? (
        <Text accessibilityRole="alert">{t("gym.roll.noSignal", { count: roll.waiting })}</Text>
      ) : null}
      {message ? <Text accessibilityRole="alert">{inWords(message)}</Text> : null}
      {klass && klass.day.over > 0 && klass.day.limit !== null ? (
        <Text>{t("gym.roll.over", { count: klass.day.over, limit: klass.day.limit })}</Text>
      ) : null}
      {list.data ? (
        <View>
          <Text>
            {classTime(list.data.class)} · {list.data.class.booked} booked of{" "}
            {list.data.class.places ?? "unlimited"}
            {list.data.gearLine
              ? ` · ${t("gym.bring.classNeeds", { line: list.data.gearLine })}`
              : ""}
          </Text>
          <List empty={klass?.day.turnUp ? t("gym.roll.nobodyTurnUp") : t("gym.roll.nobody")}>
            {roll.bookings
              // Cancelled and moved bookings are not on the list a coach ticks.
              .filter((b) => b.state && b.state in STATE_LABEL)
              .map((booking) => {
                const name = booking.person?.name ?? "No name";
                const away = booking.state === "given_away" || booking.state === "no_show_given";
                const sending = busy || roll.busy(booking.id);
                const personId = booking.person?.id ?? null;
                const told = personId !== null && calling === personId ? care.data : undefined;
                const marks = [
                  ...marksOf(booking),
                  guestOfLabel(booking.care),
                  noPhotosLabel(booking.care),
                  toSignLabel(booking.care),
                  checkIdLabel(booking.care),
                ].filter(Boolean);
                return (
                  <View key={booking.id}>
                    <Row
                      title={withAdultLine(name, booking.adult)}
                      detail={`${
                        away && booking.goneAt
                          ? t("gym.roll.notHereBy", {
                              time: formatClock(booking.goneAt, list.data?.class.timeZone),
                            })
                          : STATE_LABEL[booking.state ?? ""]
                      }${booking.markedBy ? ` (${booking.markedBy})` : ""}${marks
                        .map((word) => ` · ${word}`)
                        .join(
                          "",
                        )}${booking.onHold ? " · On hold" : ""}${booking.missing ? ` · ${missingLabel(list.data?.needs, booking)}` : ""}${booking.healthNote ? ` · Health note${booking.healthLine ? `: ${booking.healthLine}` : ""}` : ""}${gearToHandOver(
                        booking.gear,
                      )
                        .map((line) => ` · ${line}`)
                        .join("")}`}
                    />
                    {personId && booking.care?.care && booking.state !== "waiting" ? (
                      <Button
                        label={t("gym.care.callFor", { name })}
                        quiet
                        busy={care.isPending && calling === personId}
                        onPress={() => void call(personId)}
                      />
                    ) : null}
                    {told ? <Told told={told} /> : null}
                    {booking.state === "booked" || booking.state === "no_show" ? (
                      <Button
                        label={`Tick ${name}`}
                        busy={sending}
                        onPress={() => void roll.press(booking, true)}
                      />
                    ) : null}
                    {booking.state === "booked" ? (
                      <Button
                        label={`${name} did not come`}
                        quiet
                        busy={busy}
                        onPress={() => say(noShow.mutateAsync({ bookingId: booking.id }))}
                      />
                    ) : null}
                    {booking.state === "attended" ? (
                      <Button
                        label={`Untick ${name}`}
                        quiet
                        busy={sending}
                        onPress={() => void roll.press(booking, false)}
                      />
                    ) : null}
                    {away ? (
                      <Button
                        label={t("gym.roll.letInNamed", { name })}
                        busy={busy}
                        onPress={() => say(letBackIn.mutateAsync({ bookingId: booking.id }))}
                      />
                    ) : null}
                  </View>
                );
              })}
          </List>
        </View>
      ) : null}
    </Screen>
  );
}

const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** Whom to call for one person, and a child's care details, in their parent's words. */
function Told({ told }: { told: NonNullable<ReturnType<Hooks["useCareOf"]>["data"]> }) {
  const { contact, details } = told;
  const lines = [
    { label: t("gym.care.allergies"), value: details?.allergies },
    { label: t("gym.care.medicine"), value: details?.medicine },
    { label: t("gym.care.collect"), value: details?.collect },
  ].filter((line) => line.value);
  return (
    <View accessibilityLiveRegion="polite">
      <Row
        title={
          contact
            ? [contact.name, contact.relation].filter(Boolean).join(" · ")
            : t("gym.care.nobody")
        }
        detail={contact?.phone ?? null}
        {...(contact ? { onPress: () => void Linking.openURL(telOf(contact.phone)) } : {})}
      />
      {lines.map((line) => (
        <Row key={line.label} title={line.value ?? ""} detail={line.label} />
      ))}
    </View>
  );
}
