// What a member has standing with their coaches, on the phone (stage 174, ADRs 2341 and 2344): who
// their coach is, the times kept every week, the next review, and asking for somebody else. The
// website's is bookings-one-to-ones/coaching.tsx, from the same run (useCoaching). No drawing has
// these; each question is the sheet of "cancel-late" (.kim/mockups/gym/coaching/). Who is asked
// about is never told: it goes to whoever manages the coaches.
import {
  type BookingsHooks,
  type Coaching,
  type MyCoachPerson,
  type MyOneToOne,
  reviewLine,
  type WeeklyTime,
  weeklyLabel,
  weeklyNotes,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

function AskWho({
  title,
  staff,
  anyone,
  coaching,
  onSend,
  onClose,
}: {
  title: string;
  /** Null while they are being read. */
  staff: readonly { id: string; name: string | null }[] | null;
  /** Anyone else will do. */
  anyone: boolean;
  coaching: Coaching;
  onSend: (staffMemberId: string | null) => Promise<boolean>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(anyone ? "anyone" : null);
  const choices = [
    ...(anyone ? [{ id: "anyone", name: t("gym.myCoach.anyoneElse") }] : []),
    ...(staff ?? []),
  ];
  return (
    <Sheet open title={title} onClose={() => !coaching.busy && onClose()}>
      <View style={styles.sheet}>
        <Text tone="muted">{t("gym.myCoach.askLine")}</Text>
        {staff ? (
          <List>
            {choices.map((s, i) => (
              <OptionRow
                key={s.id}
                divider={i > 0}
                title={s.name ?? t("gym.bookings.coach")}
                hasDetail={false}
                selected={chosen === s.id}
                onPress={() => setChosen(s.id)}
              />
            ))}
          </List>
        ) : (
          <PageSkeleton inPage shape="list" label="who gives it" />
        )}
        {coaching.problem ? (
          <Text tone="danger" accessibilityRole="alert">
            {coaching.problem}
          </Text>
        ) : null}
        <Button
          size="large"
          label={t("gym.myCoach.send")}
          busy={coaching.busy}
          disabled={!chosen}
          onPress={() =>
            void onSend(chosen === "anyone" ? null : chosen).then((sent) => sent && onClose())
          }
        />
        <Button
          quiet
          size="large"
          label={t("gym.coachDay.notNow")}
          disabled={coaching.busy}
          onPress={onClose}
        />
      </View>
    </Sheet>
  );
}

/** "I'd like a different coach", on a booking: asked once, and it can be taken back. */
export function DifferentCoach({
  bookings,
  coaching,
  one,
}: {
  bookings: Pick<BookingsHooks, "useOneToOneTimes">;
  coaching: Coaching;
  one: MyOneToOne;
}) {
  const [open, setOpen] = useState(false);
  const times = bookings.useOneToOneTimes(
    open && one.serviceId ? { serviceId: one.serviceId } : null,
  );
  const asked = coaching.askedOn(one.id);
  if (asked) {
    return (
      <>
        <Text tone="muted">{t("gym.myCoach.waiting")}</Text>
        <Button
          quiet
          label={t("gym.myCoach.takeBack")}
          disabled={coaching.busy}
          onPress={() => void coaching.takeBack(asked.id)}
        />
      </>
    );
  }
  return (
    <>
      <Button quiet label={t("gym.myCoach.different")} onPress={() => setOpen(true)} />
      {open ? (
        <AskWho
          anyone
          title={t("gym.myCoach.different")}
          staff={
            times.data?.staffMembers.filter((s) => s.id !== one.staffMember?.id) ??
            (times.error ? [] : null)
          }
          coaching={coaching}
          onSend={(id) => coaching.askDifferent(one, id)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Their coach, times kept every week and next reviews, under what can be booked. */
export function Standing({
  bookings,
  coaching,
}: {
  bookings: Pick<BookingsHooks, "useCoachList">;
  coaching: Coaching;
}) {
  const [asking, setAsking] = useState<MyCoachPerson | null>(null);
  const [stopping, setStopping] = useState<WeeklyTime | null>(null);
  const coaches = bookings.useCoachList().data?.coaches ?? [];
  const several = coaching.people.length > 1;
  const people = coaching.people.filter(
    (p) => p.coach || p.asks.length || p.reviews.length || coaches.length,
  );
  const forWhom = (name: string | null | undefined) =>
    several && name ? t("gym.oneToOne.forName", { name }) : "";
  return (
    <>
      {coaching.said ? (
        <View accessibilityLiveRegion="polite">
          <Text>{coaching.said}</Text>
        </View>
      ) : null}
      {coaching.problem && !asking ? (
        <Text tone="danger" accessibilityRole="alert">
          {coaching.problem}
        </Text>
      ) : null}
      {coaching.weekly.length ? (
        <>
          <GroupHeading label={t("gym.weeklyTime.title")} hasCount={false} />
          <List>
            {coaching.weekly.map((w, i) => (
              <ItemRow
                key={w.id}
                divider={i > 0}
                title={weeklyLabel(w)}
                detail={[
                  t("gym.weeklyTime.with", {
                    service: w.service ?? t("gym.oneToOne.one"),
                    name: w.staffMember.name ?? "",
                  }),
                  forWhom(w.person?.name),
                  ...weeklyNotes(w),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                hasStatus={false}
                onPress={() => setStopping(w)}
              />
            ))}
          </List>
        </>
      ) : null}
      {people.length ? (
        <>
          <GroupHeading label={t("gym.myCoach.title")} hasCount={false} />
          <List>
            {people.map((p) => {
              const mine = p.asks.find((a) => a.kind === "mine");
              return (
                <Row
                  key={p.personId}
                  title={p.coach?.name ?? t("gym.myCoach.none")}
                  detail={[
                    forWhom(p.name),
                    ...p.reviews.map((r) => [r.service, reviewLine(r)].filter(Boolean).join(" · ")),
                    mine
                      ? t("gym.myCoach.waitingMine", { name: mine.staffMember?.name ?? "" })
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              );
            })}
          </List>
          {people.map((p) => {
            const mine = p.asks.find((a) => a.kind === "mine");
            if (mine) {
              return (
                <Button
                  key={p.personId}
                  quiet
                  label={t("gym.myCoach.takeBack")}
                  disabled={coaching.busy}
                  onPress={() => void coaching.takeBack(mine.id)}
                />
              );
            }
            return !p.coach && coaches.length ? (
              <Button
                key={p.personId}
                quiet
                label={
                  several ? t("gym.myCoach.askFor", { name: p.name ?? "" }) : t("gym.myCoach.ask")
                }
                onPress={() => setAsking(p)}
              />
            ) : null;
          })}
        </>
      ) : null}
      {asking ? (
        <AskWho
          anyone={false}
          title={t("gym.myCoach.askWho")}
          staff={coaches}
          coaching={coaching}
          onSend={(id) => (id ? coaching.askMine(asking, id) : Promise.resolve(false))}
          onClose={() => setAsking(null)}
        />
      ) : null}
      <Sheet
        open={Boolean(stopping)}
        title={stopping ? t("gym.weeklyTime.stopAsk", { what: weeklyLabel(stopping) }) : ""}
        onClose={() => !coaching.busy && setStopping(null)}
      >
        {stopping ? (
          <View style={styles.sheet}>
            <Text>{t("gym.weeklyTime.stopLine")}</Text>
            <Button
              destructive
              size="large"
              label={t("gym.weeklyTime.stopIt")}
              busy={coaching.busy}
              onPress={() => void coaching.stopWeekly(stopping.id).then(() => setStopping(null))}
            />
            <Button
              quiet
              size="large"
              label={t("gym.oneToOne.keepIt")}
              disabled={coaching.busy}
              onPress={() => setStopping(null)}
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
