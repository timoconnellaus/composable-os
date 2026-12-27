// A coach's page on a gym's phone app: their photo and words, the certificates they chose to show,
// what they teach and when, their next classes, and a one to one with them.
// Follows the owner's drawing (.kim/mockups/gym/coach-pages/, `team-5`); the certificates and the
// next classes are under it, in the same rows. Opened from a class, a one to one or the list of
// everyone, and each says where the way back goes. What is on it is the host's answer: a page
// turned off, or a coach who has left, is not there.
import type { BookingsHooks, CoachPageAt } from "@composable-os/pack-bookings/client";
import {
  bookedWith,
  comingLabel,
  firstNameOf,
  initialsOf,
  teachesLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import {
  BookOneToOne,
  type BookOneToOneHooks,
  type OneToOneAgreements,
} from "../bookings-native-one-to-ones/book-one-to-one.tsx";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";

export interface CoachPageProps {
  bookings: BookOneToOneHooks & Pick<BookingsHooks, "useCoachPage" | "useOneToOnes">;
  /** For what must be agreed to before booking one to one. */
  agreements?: OneToOneAgreements;
  mediaUrl?: (id: string, width: number) => string;
}

export function CoachPageScreen({
  bookings,
  agreements,
  mediaUrl,
  id,
  back,
  onBack,
  onClass,
}: CoachPageProps & CoachPageAt) {
  useWholeScreen();
  const read = bookings.useCoachPage(id);
  const offered = bookings.useOneToOnes();
  const [booking, setBooking] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const coach = read.data?.page;

  const service = offered.data?.services.find((s) => s.id === booking);
  if (coach && service) {
    return (
      <BookOneToOne
        key={service.id}
        bookings={bookings}
        agreements={agreements}
        service={service}
        currency={offered.data?.currency ?? null}
        mediaUrl={mediaUrl}
        withStaffMember={coach.id}
        back={coach.name}
        onBack={() => setBooking(null)}
        onBooked={(made, forName) => {
          setBooking(null);
          setNotice(bookedWith(made, forName));
          void read.refetch?.();
        }}
      />
    );
  }

  if (!coach) {
    return (
      <Screen>
        <BackHeader back={back} onBack={onBack} title={t("gym.coachPage.title")} />
        {read.error ? (
          <>
            <Text tone="danger" accessibilityRole="alert">
              {t("gym.coachPage.offline")}
            </Text>
            <Button
              quiet
              label={t("gym.coachPage.tryAgain")}
              onPress={() => void read.refetch?.()}
            />
          </>
        ) : read.data ? (
          <EmptyState title={t("gym.coachPage.gone")} line={t("gym.coachPage.goneLine")} />
        ) : (
          <PageSkeleton shape="record" label="this person" />
        )}
      </Screen>
    );
  }

  const book = (serviceId: string) => {
    setNotice(null);
    setBooking(serviceId);
  };
  // One thing to book is the button along the foot; several are a list to pick from.
  const [only, ...others] = coach.oneToOnes;
  const press = (klass: (typeof coach.next)[number]) =>
    onClass ? { onPress: () => onClass(klass) } : {};
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={coach.name} />
          <View style={styles.photo}>
            <Face name={coach.name} photo={coach.photo} />
          </View>
          {coach.words ? <Text size="body">{coach.words}</Text> : null}
          {coach.teaches.length ? (
            <Group label={t("gym.coachPage.teaches")}>
              {coach.teaches.map((kind, i) =>
                onClass ? (
                  <ItemRow
                    key={kind.title}
                    divider={i > 0}
                    title={kind.title}
                    detail={teachesLine(kind)}
                    hasStatus={false}
                    {...press(kind.next)}
                  />
                ) : (
                  <Row key={kind.title} title={kind.title} detail={teachesLine(kind)} />
                ),
              )}
            </Group>
          ) : null}
          {coach.next.length ? (
            <Group label={t("gym.coachPage.nextClasses")}>
              {coach.next.map((klass, i) =>
                onClass ? (
                  <ItemRow
                    key={klass.id}
                    divider={i > 0}
                    title={comingLabel(klass)}
                    detail={klass.title}
                    hasStatus={false}
                    {...press(klass)}
                  />
                ) : (
                  <Row key={klass.id} title={comingLabel(klass)} detail={klass.title} />
                ),
              )}
            </Group>
          ) : null}
          {coach.certificates.length ? (
            <Group label={t("gym.coachPage.certificates")}>
              {coach.certificates.map((name) => (
                <Row key={name} title={name} />
              ))}
            </Group>
          ) : null}
          {others.length ? (
            <Group label={t("gym.coachPage.oneToOnes")}>
              {coach.oneToOnes.map((one, i) => (
                <ItemRow
                  key={one.serviceId}
                  divider={i > 0}
                  title={one.title}
                  hasDetail={false}
                  hasStatus={false}
                  onPress={() => book(one.serviceId)}
                />
              ))}
            </Group>
          ) : null}
        </Screen>
      </View>
      {notice ? (
        <View style={styles.foot} accessibilityLiveRegion="polite">
          <Notice tone="done" message={notice} hasAction={false} />
        </View>
      ) : null}
      {only && !others.length ? (
        <ActionBar
          actions={
            <Button
              size="large"
              label={t("gym.coachPage.bookWith", { name: firstNameOf(coach.name) })}
              // Until what is offered is read there is nothing to open.
              busy={!offered.data}
              onPress={() => book(only.serviceId)}
            />
          }
        />
      ) : null}
    </View>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <GroupHeading label={label} hasCount={false} />
      <List>{children}</List>
    </>
  );
}

/** Their photo in a round, or their initials while there is none or it does not load. */
export function Face({
  name,
  photo,
  size = 92,
}: {
  name: string;
  photo: string | null;
  size?: number;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const round = { width: size, height: size, borderRadius: size / 2 };
  return photo && photo !== broken ? (
    <Image
      source={{ uri: photo }}
      style={round}
      resizeMode="cover"
      alt={t("gym.coachPage.photo", { name })}
      onError={() => setBroken(photo)}
    />
  ) : (
    <View
      style={[styles.initials, round]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text size={size > 60 ? "title" : "small"} weight="semibold">
        {initialsOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  photo: { alignItems: "center" },
  initials: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.surface,
  },
  foot: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm, paddingBottom: 12 },
});
