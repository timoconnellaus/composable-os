// One person's make-up classes on the phone (stage 182): each with its last day, what it can be used
// for and what it is in place of; pressed, the classes that take it, each with its press. No drawing
// shows these: they are made from the shared parts, the list of classes as "Change to" is. Which
// classes take one, and whether there is still a place at the press, is the host's answer.
import {
  type BookingsHooks,
  dayAndTime,
  lastDayWords,
  type MakeUp,
  type MakeUpClass,
  type MakeUpPerson,
  makeUpForWords,
  missedWords,
  placesLabel,
  takesFromWords,
  useMakeUpBooking,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Fragment, useState } from "react";
import { StyleSheet, View } from "react-native";
import { TimeRow } from "../bookings-native-timetable/time-row.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export type MakeUpHooks = Pick<BookingsHooks, "useMakeUps" | "useMakeUpClasses" | "useBook">;

export function MakeUpsScreen({
  bookings,
  personId,
  back,
  onBack,
}: {
  bookings: MakeUpHooks;
  personId: string;
  back: string;
  onBack: () => void;
}) {
  const read = bookings.useMakeUps();
  const person = read.data?.people.find((one) => one.personId === personId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const opened = person?.makeUps.find((one) => one.id === openId);
  if (person && opened) {
    return (
      <MakeUpClasses
        bookings={bookings}
        person={person}
        makeUp={opened}
        onBack={() => setOpenId(null)}
        onBooked={(words) => {
          setSaid(words);
          setOpenId(null);
        }}
        onStale={() => void read.refetch?.()}
      />
    );
  }
  const child = person && !person.self ? person.name : null;
  return (
    <Screen>
      <BackHeader
        back={back}
        onBack={onBack}
        title={t("gym.makeUp.title")}
        {...(child ? { line: t("gym.makeUp.onlyFor", { name: child }) } : {})}
      />
      {said ? (
        <View accessibilityLiveRegion="polite">
          <Notice message={said} hasAction={false} />
        </View>
      ) : null}
      {person ? (
        <List>
          {person.makeUps.map((makeUp, i) => (
            <ItemRow
              key={makeUp.id}
              title={lastDayWords(makeUp)}
              detail={[makeUpForWords(makeUp), missedWords(makeUp)].filter(Boolean).join("\n")}
              hasStatus={false}
              divider={i > 0}
              onPress={() => {
                setSaid(null);
                setOpenId(makeUp.id);
              }}
            />
          ))}
        </List>
      ) : (
        <Text tone="muted">{t("gym.makeUp.nothing")}</Text>
      )}
    </Screen>
  );
}

function MakeUpClasses({
  bookings,
  person,
  makeUp,
  onBack,
  onBooked,
  onStale,
}: {
  bookings: MakeUpHooks;
  person: MakeUpPerson;
  makeUp: MakeUp;
  onBack: () => void;
  onBooked: (said: string) => void;
  onStale: () => void;
}) {
  const using = useMakeUpBooking(
    { useState },
    bookings,
    { makeUp, person },
    { booked: onBooked, stale: onStale },
  );
  return (
    <Screen>
      <BackHeader
        back={t("gym.makeUp.title")}
        onBack={onBack}
        title={t("gym.makeUp.takes")}
        line={lastDayWords(makeUp)}
      />
      {using.problem ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Banner tone="attention" message={using.problem} />
        </View>
      ) : null}
      {using.failed ? (
        <>
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.repeat.noAnswer")}
          </Text>
          <Button quiet label={t("gym.app.home.tryAgain")} onPress={using.again} />
        </>
      ) : using.loading ? (
        <PageSkeleton inPage shape="list" label="the classes it takes" />
      ) : using.classes.length ? (
        <List>
          {using.classes.map((klass, i) => (
            <Fragment key={klass.id}>
              {i > 0 ? <View style={styles.divider} /> : null}
              <TimeRow
                {...rowOf(klass)}
                busy={using.to === klass.id}
                disabled={using.to !== null || klass.takesFrom !== null}
                onPress={() => void using.bookIt(klass)}
              />
            </Fragment>
          ))}
        </List>
      ) : (
        <Text tone="muted">{t("gym.makeUp.none")}</Text>
      )}
    </Screen>
  );
}

/** When it is, then the class, who coaches it and the places left, or from when it can be had. */
function rowOf(klass: MakeUpClass) {
  const when = klass.startsAt ? dayAndTime(klass.startsAt, klass.timeZone) : "";
  const detail = [
    klass.title,
    klass.staffMember?.name,
    takesFromWords(klass) || placesLabel(klass.places),
  ]
    .filter(Boolean)
    .join(" · ");
  const action = klass.takesFrom ? undefined : t("gym.makeUp.book");
  return { when, detail, action, said: [action, when, detail].filter(Boolean).join(", ") };
}

const styles = StyleSheet.create({
  divider: { height: 1, alignSelf: "stretch", backgroundColor: theme.color.border },
});
