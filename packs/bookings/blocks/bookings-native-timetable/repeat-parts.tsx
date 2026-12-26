// A class every week, on the phone: the question before one is stopped, and the page that books
// several dates in one go (stage 166). The question follows the drawing the owner agreed
// (.kim/mockups/gym/classes/, "rep-one" and "cal-stop"), and asks what the drawing left to say: what
// becomes of those booked already. The page of dates has no drawing of its own: it is made from
// the same parts. Neither holds a rule: which dates are open is the host's answer.

import { purchaseErrorWords } from "@composable-os/client";
import {
  type BookingsHooks,
  type Bring,
  datesSaid,
  dayAndTime,
  keepLabel,
  type RepeatOffer,
  type WeeklySteps,
  weekdayName,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** "Stop every Tuesday?": keep the ones already booked, or cancel them too. */
export function StopSheet({ steps }: { steps: WeeklySteps }) {
  const { asked, busy } = steps;
  return (
    <Sheet
      open={asked !== null}
      title={asked ? t("gym.repeat.stopAsk", { day: weekdayName(asked.weekday) }) : ""}
      onClose={() => {
        if (!busy) steps.keepOn();
      }}
    >
      {asked ? (
        <View style={styles.sheet}>
          <Text>{t("gym.repeat.stopLine")}</Text>
          {asked.held ? (
            <>
              <Button
                size="large"
                label={keepLabel(asked.held)}
                busy={busy}
                onPress={() => void steps.stop(asked, true)}
              />
              <Button
                destructive
                size="large"
                label={t("gym.repeat.stopAll", { count: asked.held })}
                disabled={busy}
                onPress={() => void steps.stop(asked, false)}
              />
            </>
          ) : (
            <Button
              destructive
              size="large"
              label={t("gym.repeat.stop", { day: weekdayName(asked.weekday) })}
              busy={busy}
              onPress={() => void steps.stop(asked, true)}
            />
          )}
          <Button
            quiet
            size="large"
            label={t("gym.repeat.keepOn")}
            disabled={busy}
            onPress={steps.keepOn}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/** The next dates of a class, each on or off, and one press that books those that are on. */
export function DatesPage({
  bookings,
  offer,
  className,
  zone,
  forPersonId,
  bring,
  onBack,
  onBooked,
}: {
  bookings: Pick<BookingsHooks, "useBookDates">;
  offer: RepeatOffer;
  className: string;
  zone: string | null;
  forPersonId?: string | undefined;
  /** What they picked on the class's page, for each of the dates. */
  bring?: Pick<Bring, "gear" | "eachTime"> | undefined;
  onBack: () => void;
  /** What came of them, in words. */
  onBooked: (said: string) => void;
}) {
  const book = bookings.useBookDates();
  const [off, setOff] = useState<readonly string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const wanted = offer.dates.filter((date) => !off.includes(date.classId));

  async function bookThem() {
    if (book.isPending) return;
    setProblem(null);
    try {
      const { dates } = await book.mutateAsync({
        classIds: wanted.map((date) => date.classId),
        ...(forPersonId ? { forPersonId } : {}),
        ...bring?.gear,
      });
      const said = datesSaid(dates, zone);
      // None of them booked is a refusal: it stays here, with the dates.
      if (dates.every((date) => date.result === "refused")) setProblem(said);
      else onBooked(said);
    } catch (error) {
      setProblem(purchaseErrorWords(error) ?? t("gym.repeat.noAnswer"));
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={className}
            onBack={onBack}
            title={t("gym.repeat.datesRow")}
            line={t("gym.repeat.datesLine")}
          />
          {problem ? <Banner tone="attention" message={problem} /> : null}
          <List>
            {offer.dates.map((date, i) => {
              const on = !off.includes(date.classId);
              return (
                <SwitchRow
                  key={date.classId}
                  label={dayAndTime(date.startsAt, zone)}
                  on={on}
                  disabled={book.isPending}
                  divider={i > 0}
                  onChange={(next) =>
                    setOff(next ? off.filter((id) => id !== date.classId) : [...off, date.classId])
                  }
                />
              );
            })}
          </List>
        </Screen>
      </View>
      <ActionBar
        hasLine={Boolean(bring?.eachTime)}
        line={bring?.eachTime ?? undefined}
        actions={
          <Button
            size="large"
            label={t("gym.repeat.bookDates", { count: wanted.length })}
            busy={book.isPending}
            disabled={!wanted.length}
            onPress={() => void bookThem()}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  sheet: { gap: theme.space.sm + 2, paddingTop: theme.space.sm },
});
