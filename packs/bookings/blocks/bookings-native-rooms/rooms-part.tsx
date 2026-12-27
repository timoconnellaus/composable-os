// The rooms a member can book on a gym's phone app: a sauna, a recovery room, a court.
// Follows the owner's drawing (.kim/mockups/gym/plans/member.html, "book" then Rooms, and "room").
// The app puts it on Book beside the classes, and the page of one already booked on Calendar
// (calendar-opener.tsx):
//
//   const rooms = useRoomsPart({ bookings, agreements, mediaUrl, pay });
//   memberTabs({ …, book: rooms ? [rooms] : [], calendar: calendarTab({ …, openers }) })
//
// A business with no room open to customers has no such switch at all.
import type { PayInApp } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { roomBookedLine } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  CouldNotLoad,
  type OneToOneAgreements,
} from "../bookings-native-one-to-ones/book-one-to-one.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPartContext } from "../native-base/tab-parts.tsx";
import { theme } from "../native-base/theme.ts";
import { BookRoom, type BookRoomHooks } from "./book-room.tsx";
import { RoomCard } from "./room-card.tsx";

export interface RoomsProps {
  bookings: BookRoomHooks & Pick<BookingsHooks, "useRooms" | "useCancelRoom">;
  agreements?: OneToOneAgreements;
  mediaUrl?: (id: string, width: number) => string;
  /** Paying by card in the app (stage 171). Without it a room is paid for at the business. */
  pay?: PayInApp;
}

export interface RoomsPart {
  key: string;
  label: string;
  render: (context: TabPartContext) => ReactNode;
}

/** Rooms as a part of Book. */
export function roomsPart(props: RoomsProps): RoomsPart {
  return {
    key: "rooms",
    label: t("gym.room.title"),
    render: (context) => <RoomsScreen {...props} context={context} />,
  };
}

/** The part, once the business opens a room to customers; nothing until then. */
export function useRoomsPart(props: RoomsProps): RoomsPart | null {
  const { bookings, agreements, mediaUrl, pay } = props;
  const offered = (bookings.useRooms().data?.rooms.length ?? 0) > 0;
  return useMemo(
    () =>
      offered
        ? roomsPart({
            bookings,
            ...(agreements ? { agreements } : {}),
            ...(mediaUrl ? { mediaUrl } : {}),
            ...(pay ? { pay } : {}),
          })
        : null,
    [offered, bookings, agreements, mediaUrl, pay],
  );
}

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

export function RoomsScreen({
  bookings,
  agreements,
  mediaUrl,
  pay,
  context,
}: RoomsProps & { context: Pick<TabPartContext, "from"> }) {
  const offered = bookings.useRooms();
  const cancel = bookings.useCancelRoom();
  const [opened, setOpened] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; undo: string | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Takes back one just booked. */
  async function undo(roomBookingId: string) {
    setNotice(null);
    try {
      const answer = await cancel.mutateAsync({ roomBookingId });
      if (answer.result === "refused") setProblem(answer.message);
      void offered.refetch?.();
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  const rooms = offered.data?.rooms ?? [];
  const zone = offered.data?.timeZone ?? null;
  const room = rooms.find((r) => r.id === opened);
  if (room) {
    return (
      <BookRoom
        key={room.id}
        bookings={bookings}
        agreements={agreements}
        room={room}
        mediaUrl={mediaUrl}
        back={t("gym.room.title")}
        onBack={() => setOpened(null)}
        pay={pay}
        onSaid={(message) => {
          setOpened(null);
          setProblem(null);
          // Paid for: taking it back is a refund, so there is no Undo.
          setNotice({ message, undo: null });
          void offered.refetch?.();
        }}
        onBooked={(made, forName) => {
          setOpened(null);
          setProblem(null);
          // One that starts too soon to be cancelled has nothing to undo: the check said so.
          setNotice({
            message: roomBookedLine(made, forName),
            undo: made.freeUntil ? made.roomBookingId : null,
          });
          void offered.refetch?.();
        }}
      />
    );
  }
  const undoes = notice?.undo;
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={context.from}>
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {offered.error ? (
            <CouldNotLoad onAgain={() => void offered.refetch?.()} />
          ) : !offered.data ? (
            <PageSkeleton shape="cards" label="the rooms" />
          ) : rooms.length ? (
            rooms.map((r) => (
              <RoomCard
                key={r.id}
                room={r}
                zone={zone}
                mediaUrl={mediaUrl}
                onPress={() => {
                  setNotice(null);
                  setProblem(null);
                  setOpened(r.id);
                }}
              />
            ))
          ) : (
            <EmptyState title={t("gym.room.none")} line={t("gym.room.noneLine")} />
          )}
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
