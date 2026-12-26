// An update that was sent (agreed mock-up: .kim/mockups/gym/weekly-updates/mock.html
// #weekly-check-in, its reply; ADR 1770): each question with what was answered, the photo, and the
// coach's words. And the list of them all, newest first. They hold no state.
import type { ShownPhoto } from "@composable-os/client";
import { saidWords, type UpdateSent } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { MemberPhoto } from "../native-photos/member-photo.tsx";

export interface UpdateSentViewProps {
  /** "Weekly update". */
  title: string;
  /** "Sun 3 Jan · Sent late". */
  line: string;
  update: UpdateSent;
  photo: ShownPhoto | undefined;
  onPhotoLapsed?: (() => void) | undefined;
  backTo: string;
  onBack: () => void;
}

export function UpdateSentView({
  title,
  line,
  update,
  photo,
  onPhotoLapsed,
  backTo,
  onBack,
}: UpdateSentViewProps) {
  return (
    <Screen>
      <BackHeader back={backTo} onBack={onBack} title={title} line={line} />
      <View style={styles.answers}>
        {update.answers
          .filter((answer) => answer.kind !== "photo")
          .map((answer) => (
            <View key={answer.id} style={styles.answer}>
              <Text size="small" tone="muted">
                {answer.words}
              </Text>
              <Text>{saidWords(answer)}</Text>
            </View>
          ))}
        {update.photo ? (
          <View style={styles.answer}>
            <Text size="small" tone="muted">
              {t("gym.updates.photo")}
            </Text>
            <View style={styles.photo}>
              <MemberPhoto
                photo={photo}
                label={t("gym.updates.yourPhoto")}
                large
                onLapsed={onPhotoLapsed}
              />
            </View>
          </View>
        ) : null}
      </View>
      <GroupHeading
        tone="default"
        label={update.coach ?? t("gym.updates.yourCoach")}
        hasCount={false}
      />
      <View style={styles.reply}>
        <Text tone={update.reply ? "default" : "muted"}>
          {update.reply ?? t("gym.updates.noReply")}
        </Text>
      </View>
    </Screen>
  );
}

export interface UpdatesListViewProps {
  rows: { id: string; title: string; detail: string; status: string; onPress: () => void }[];
  /** Earlier ones the coach they have now can't read, theirs to show. */
  share: { title: string; line: string; busy: boolean; onShare: () => void } | null;
  /** What just happened: they can read them now, or it did not work. */
  said: { message: string; failed: boolean } | null;
  onBack: () => void;
}

export function UpdatesListView({ rows, share, said, onBack }: UpdatesListViewProps) {
  return (
    <Screen>
      <BackHeader
        back={t("gym.training.training")}
        onBack={onBack}
        title={t("gym.updates.yours")}
      />
      {said ? (
        <Notice tone={said.failed ? "failed" : "done"} message={said.message} hasAction={false} />
      ) : null}
      {share ? (
        <View style={styles.share}>
          <Text weight="semibold">{share.title}</Text>
          <Text tone="muted">{share.line}</Text>
          <Button
            quiet
            label={t("gym.updates.shareYes")}
            busy={share.busy}
            onPress={share.onShare}
          />
        </View>
      ) : null}
      <List>
        {rows.map((row, i) => (
          <ItemRow
            key={row.id}
            title={row.title}
            detail={row.detail}
            hasStatus={false}
            strongStatus={Boolean(row.status)}
            status={row.status}
            divider={i > 0}
            onPress={row.onPress}
          />
        ))}
      </List>
    </Screen>
  );
}

const card = {
  gap: theme.space.sm,
  padding: theme.space.md,
  borderRadius: theme.radius,
  backgroundColor: theme.color.surface,
} as const;
const styles = StyleSheet.create({
  reply: card,
  share: card,
  answers: { gap: theme.space.md },
  answer: { gap: theme.space.xs },
  photo: { aspectRatio: 1, width: "100%", borderRadius: theme.radius, overflow: "hidden" },
});
