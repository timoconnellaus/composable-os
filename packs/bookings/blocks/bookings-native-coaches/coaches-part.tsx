// The coaches of a gym on its phone app: a row on Home that opens the list of them, and each one's
// page, which a class and a one to one open too. The app asks once whether there are any:
//
//   const coaches = useCoachPages({ bookings, agreements, mediaUrl });
//   memberTabs({ …, coaches, home: [newsPart(…), ...coachesParts(coaches)] })
//
// A gym that has turned these pages off has no row, and a class says its coach's name as before.
import type { BookingsHooks, Coach, CoachPageAt } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useMemo, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPart } from "../native-base/tab-parts.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { type CoachPageProps, CoachPageScreen } from "./coach-page.tsx";

export interface CoachPages {
  coaches: readonly Coach[];
  /** Whether this coach has a page to open. */
  has: (id: string) => boolean;
  render: (at: CoachPageAt) => ReactNode;
}

/** The coaches' pages, once there are any; nothing until then. */
export function useCoachPages(
  props: CoachPageProps & { bookings: Pick<BookingsHooks, "useCoachList"> },
): CoachPages | null {
  const { bookings, agreements, mediaUrl } = props;
  const coaches = bookings.useCoachList().data?.coaches;
  return useMemo(
    () =>
      coaches?.length
        ? {
            coaches,
            has: (id) => coaches.some((coach) => coach.id === id),
            render: (at) => (
              <CoachPageScreen
                key={at.id}
                bookings={bookings}
                {...(agreements ? { agreements } : {})}
                {...(mediaUrl ? { mediaUrl } : {})}
                {...at}
              />
            ),
          }
        : null,
    [coaches, bookings, agreements, mediaUrl],
  );
}

/** The row on Home; none while there are no pages. */
export function coachesParts(pages: CoachPages | null): readonly TabPart[] {
  if (!pages) return [];
  return [
    {
      key: "coaches",
      render: ({ from, show }) => (
        <List>
          <ItemRow
            title={t("gym.coachPage.title")}
            detail={t("gym.coachPage.row")}
            hasStatus={false}
            onPress={() =>
              show((onBack) => <CoachesScreen pages={pages} back={from} onBack={onBack} />)
            }
          />
        </List>
      ),
    },
  ];
}

export function CoachesScreen({
  pages,
  back,
  onBack,
}: {
  pages: CoachPages;
  back: string;
  onBack: () => void;
}) {
  const [opened, setOpened] = useState<string | null>(null);
  useWholeScreen();
  if (opened) {
    return pages.render({
      id: opened,
      back: t("gym.coachPage.title"),
      onBack: () => setOpened(null),
    });
  }
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={t("gym.coachPage.title")} />
      <List>
        {pages.coaches.map((coach, i) => (
          <ItemRow
            key={coach.id}
            divider={i > 0}
            title={coach.name}
            hasDetail={false}
            hasStatus={false}
            onPress={() => setOpened(coach.id)}
          />
        ))}
      </List>
    </Screen>
  );
}
