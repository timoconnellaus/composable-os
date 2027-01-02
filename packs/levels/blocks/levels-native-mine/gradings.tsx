// The gradings somebody, or a child of theirs, is invited to: book it on the event's own page, or say
// not this time. As the card on Home is drawn in .kim/mockups/gym/coaching/mock.html
// (#a-childs-level).
import {
  gradingWhen,
  invitationWords,
  type LevelsHooks,
  type MyInvitation,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import type { TabPartContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { Mark } from "./mark.tsx";

export type GradingHooks = Pick<LevelsHooks, "useMyGradings" | "useAnswerInvitation">;
/** An event's own page, over the tab. `opensFor`: the child it is to be booked for. */
export type OpenEvent = (
  eventId: string,
  page: { back: string; onBack: () => void; opensFor: string | null },
) => ReactNode;

export function Invitations({
  levels,
  event,
  from,
  show,
}: {
  levels: GradingHooks;
  event?: OpenEvent | undefined;
  from: string;
  show: TabPartContext["show"];
}) {
  const asked = levels.useMyGradings();
  const answer = levels.useAnswerInvitation();
  const [failed, setFailed] = useState(false);
  const say = async (one: MyInvitation, coming: boolean) => {
    setFailed(false);
    try {
      await answer.mutateAsync({ invitationId: one.id, coming });
    } catch {
      setFailed(true);
    }
    await asked.refetch?.();
  };
  const open = (one: MyInvitation) =>
    show((onBack) =>
      event?.(one.event.id, {
        back: from,
        opensFor: one.self ? null : one.personId,
        onBack: () => {
          onBack();
          // They may have booked it there.
          void asked.refetch?.();
        },
      }),
    );
  return (asked.data?.invitations ?? []).map((one) => (
    <View key={one.id} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Text size="heading" weight="semibold">
            {invitationWords(one)}
          </Text>
          <Text size="body" tone="muted">
            {[one.event.name, gradingWhen(one.event)].filter(Boolean).join(". ")}
          </Text>
          {one.event.venue ? (
            <Text size="body" tone="muted">
              {one.event.venue}
            </Text>
          ) : null}
        </View>
        <Mark paint={one.level.color} stripes={one.level.stripes} look={one.style} />
      </View>
      {one.booked ? (
        <Text size="body" weight="semibold">
          {t("levels.placeBooked")}
        </Text>
      ) : (
        <>
          {one.declined ? <Text size="body">{t("levels.saidNo")}</Text> : null}
          {event && !one.declined ? (
            <Button
              label={one.self ? t("levels.bookYours") : t("levels.bookFor", { name: one.name })}
              onPress={() => open(one)}
            />
          ) : null}
          {event || one.declined ? null : <Text size="body">{t("levels.bookThere")}</Text>}
          <Button
            quiet
            busy={answer.isPending}
            label={t(one.declined ? "levels.comeAfterAll" : "levels.notThisTime")}
            onPress={() => void say(one, one.declined)}
          />
        </>
      )}
      {failed ? <Text accessibilityRole="alert">{t("levels.failed")}</Text> : null}
    </View>
  ));
}

const styles = StyleSheet.create({
  card: {
    gap: theme.space.sm,
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  head: { flexDirection: "row", alignItems: "center", gap: theme.space.md },
  grow: { flex: 1, minWidth: 0 },
});
