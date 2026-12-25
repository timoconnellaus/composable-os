// One to ones on a gym's phone app: what a member can book under Book, and their own coming up.
// Follows the owner's drawing (.kim/mockups/gym/coaching/, "book-a-coach" and "cancel-late").
// The app puts it on Book beside the classes:
//
//   const oneToOnes = useOneToOnesPart({ bookings, agreements, mediaUrl });
//   memberTabs({ …, book: oneToOnes ? [oneToOnes] : [] })
//
// A business that offers customers none has no such switch at all.
import type { BookingsHooks, MyOneToOne } from "@composable-os/pack-bookings/client";
import {
  bookedWith,
  lengthsAndPrice,
  minutesWith,
  oneToOneTime,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPartContext } from "../native-base/tab-parts.tsx";
import { theme } from "../native-base/theme.ts";
import {
  BookOneToOne,
  type BookOneToOneHooks,
  CouldNotLoad,
  Loading,
  type OneToOneAgreements,
} from "./book-one-to-one.tsx";
import { MyOneToOnePage } from "./my-one-to-one.tsx";

export interface OneToOnesProps {
  bookings: BookOneToOneHooks &
    Pick<
      BookingsHooks,
      "useOneToOnes" | "useMyOneToOnes" | "useCancelOneToOne" | "useMoveOneToOne"
    >;
  agreements?: OneToOneAgreements;
  mediaUrl?: (id: string, width: number) => string;
}

export interface OneToOnesPart {
  key: string;
  label: string;
  render: (context: TabPartContext) => ReactNode;
}

/** One to ones as a part of Book. */
export function oneToOnesPart(props: OneToOnesProps): OneToOnesPart {
  return {
    key: "one-to-ones",
    label: t("gym.oneToOne.title"),
    render: (context) => <OneToOnesScreen {...props} context={context} />,
  };
}

/** The part, once the business offers customers a one to one; nothing until then. */
export function useOneToOnesPart(props: OneToOnesProps): OneToOnesPart | null {
  const { bookings, agreements, mediaUrl } = props;
  const offered = (bookings.useOneToOnes().data?.services.length ?? 0) > 0;
  return useMemo(
    () =>
      offered
        ? oneToOnesPart({
            bookings,
            ...(agreements ? { agreements } : {}),
            ...(mediaUrl ? { mediaUrl } : {}),
          })
        : null,
    [offered, bookings, agreements, mediaUrl],
  );
}

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** What is open over the list: booking one, or one already booked. */
type Opened = { book: string } | { mine: string };

export function OneToOnesScreen({
  bookings,
  agreements,
  mediaUrl,
  context,
}: OneToOnesProps & { context: Pick<TabPartContext, "from"> }) {
  const offered = bookings.useOneToOnes();
  const family = bookings.useFamily();
  // Theirs and their children's in one list: a parent has one place to look.
  const people = family.data?.people ?? [];
  const mine = bookings.useMyOneToOnes({ everyone: true });
  const cancel = bookings.useCancelOneToOne();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [notice, setNotice] = useState<{ message: string; undo?: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const reload = () => void mine.refetch?.();
  const say = (message: string, undo?: string) => {
    setOpened(null);
    setProblem(null);
    setNotice(undo ? { message, undo } : { message });
    reload();
  };

  /** Takes back one just booked. One that would cost something opens, and says what. */
  async function undo(appointmentId: string) {
    setNotice(null);
    try {
      const answer = await cancel.mutateAsync({ appointmentId, confirm: true, expect: "free" });
      if (answer.result !== "refused") reload();
      else if (answer.reason === "late_now") setOpened({ mine: appointmentId });
      else setProblem(answer.message);
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  const services = offered.data?.services ?? [];
  const currency = offered.data?.currency ?? null;
  const theirs = mine.data?.oneToOnes ?? [];
  const nameOf = (one: MyOneToOne) =>
    people.find((p) => p.personId === one.personId && !p.self)?.name ?? null;

  if (opened && "book" in opened) {
    const service = services.find((s) => s.id === opened.book);
    if (service) {
      return (
        <BookOneToOne
          key={service.id}
          bookings={bookings}
          agreements={agreements}
          service={service}
          currency={currency}
          mediaUrl={mediaUrl}
          back={context.from}
          onBack={() => setOpened(null)}
          onBooked={(made, forName) => say(bookedWith(made, forName), made.appointmentId)}
        />
      );
    }
  }
  const one = opened && "mine" in opened ? theirs.find((o) => o.id === opened.mine) : undefined;
  if (one) {
    return (
      <MyOneToOnePage
        key={one.id}
        bookings={bookings}
        one={one}
        forName={nameOf(one)}
        currency={mine.data?.currency ?? currency}
        back={context.from}
        onBack={() => setOpened(null)}
        onChanged={(said) => say(said)}
        onStale={reload}
      />
    );
  }

  const open = (next: Opened) => {
    setNotice(null);
    setProblem(null);
    setOpened(next);
  };
  const undoes = notice?.undo;
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={context.from}>
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {offered.error ? (
            <CouldNotLoad onAgain={() => void offered.refetch?.()} />
          ) : !offered.data ? (
            <Loading />
          ) : services.length ? (
            <List>
              {services.map((service, i) => (
                <ItemRow
                  key={service.id}
                  divider={i > 0}
                  title={service.title}
                  detail={lengthsAndPrice(service, currency)}
                  hasStatus={false}
                  onPress={() => open({ book: service.id })}
                />
              ))}
            </List>
          ) : (
            <EmptyState
              title={t("gym.oneToOne.noneOffered")}
              line={t("gym.oneToOne.noneOfferedLine")}
            />
          )}
          {theirs.length ? (
            <>
              <GroupHeading label={t("gym.oneToOne.comingUp")} hasCount={false} />
              <List>
                {theirs.map((o, i) => {
                  const forName = nameOf(o);
                  return (
                    <ItemRow
                      key={o.id}
                      divider={i > 0}
                      title={oneToOneTime(o)}
                      detail={[
                        o.title,
                        minutesWith(o.minutes, o.staffMember?.name),
                        forName ? t("gym.oneToOne.forName", { name: forName }) : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      hasStatus={false}
                      onPress={() => open({ mine: o.id })}
                    />
                  );
                })}
              </List>
            </>
          ) : null}
          {mine.error ? <CouldNotLoad onAgain={reload} /> : null}
        </Screen>
      </View>
      {notice && undoes ? (
        <NoticeBar
          message={notice.message}
          action={t("gym.app.undo")}
          noticeOnAction={() => void undo(undoes)}
        />
      ) : notice ? (
        <View style={styles.foot} accessibilityLiveRegion="polite">
          <Notice tone="done" message={notice.message} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  // The notice bar's own place at the foot, for a notice with nothing to press.
  foot: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    backgroundColor: theme.color.background,
  },
});
