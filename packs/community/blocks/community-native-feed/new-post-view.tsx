// A new post (stages 149 and 156): the words, up to four photos, who sees it, and Post. The first
// time, the house rules come before it. Drawn to match .kim/mockups/gym/home-feed/member-app.html
// (New post). It holds no data: feed-screen.tsx gives it, and each photo is sent as it is picked.
import type { PhotoUpload } from "@composable-os/client";
import { t } from "@composable-os/pack-community/messages";
import { Circle, CircleCheck, X } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { AddPhoto, type PhotoDevice } from "../native-photos/add-photo.tsx";

function Top({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("community.app.close")}
        onPress={onClose}
        style={styles.close}
      >
        <Icon icon={X} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
    </View>
  );
}

export function RulesView({
  rules,
  busy,
  refused,
  onAgree,
  onClose,
}: {
  rules: string[];
  busy: boolean;
  refused?: string | null;
  onAgree: () => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <Top title={t("community.app.rulesTitle")} onClose={onClose} />
          {rules.map((rule) => (
            <Text key={rule} size="body">
              {rule}
            </Text>
          ))}
          {refused ? <Text tone="danger">{refused}</Text> : null}
        </Screen>
      </View>
      <ActionBar
        actions={
          <Button
            size="large"
            label={t("community.app.rulesAgree")}
            busy={busy}
            onPress={onAgree}
          />
        }
      />
    </View>
  );
}

export interface Audience {
  key: string;
  label: string;
  line: string;
}

/** Places to add a photo: one for each added, and an empty one after it until there are enough. */
function Photos({ photos }: { photos: NewPostPhotos }) {
  return (
    <>
      <Text accessibilityRole="header" style={styles.section}>
        {t("community.app.yourPhotos")}
      </Text>
      <View style={styles.photos}>
        {photos.places.map((place) => (
          <View key={place} style={styles.photo}>
            <AddPhoto
              use="shared"
              label={t("community.app.addPhoto")}
              device={photos.device}
              upload={photos.upload}
              onSending={(sending) => photos.onSending(place, sending)}
              onAdded={(photo) => photos.onAdded(place, photo.id)}
              onRemoved={(photo) => photos.onRemoved(photo.id)}
              onEmpty={() => photos.onEmpty(place)}
            />
          </View>
        ))}
      </View>
      <Text tone="muted">{t("community.app.photoOk")}</Text>
    </>
  );
}

export interface NewPostPhotos {
  /** Each place's own key. */
  places: readonly number[];
  device: PhotoDevice;
  upload: PhotoUpload;
  onSending: (place: number, sending: boolean) => void;
  onAdded: (place: number, id: string) => void;
  /** One that was sent is taken off again. */
  onRemoved: (id: string) => void;
  onEmpty: (place: number) => void;
}

export function NewPostView({
  words,
  onWords,
  photos,
  audiences,
  to,
  onTo,
  refused,
  busy,
  onPost,
  onClose,
}: {
  words: string;
  onWords: (words: string) => void;
  /** Left out where a post may have none. */
  photos?: NewPostPhotos | undefined;
  audiences: Audience[];
  to: string | null;
  onTo: (key: string) => void;
  refused?: string | null;
  busy: boolean;
  onPost: () => void;
  onClose: () => void;
}) {
  return (
    <Form onSubmit={onPost}>
      <View style={styles.root}>
        <View style={styles.page}>
          <Screen>
            <Top title={t("community.app.newPost")} onClose={onClose} />
            <Field
              label={t("community.app.words")}
              error={refused ?? null}
              value={words}
              onChangeText={onWords}
              maxLength={2000}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              autoFocus
            />
            {photos ? <Photos photos={photos} /> : null}
            <Text accessibilityRole="header" style={styles.section}>
              {t("community.app.whoSees")}
            </Text>
            <View accessibilityRole="radiogroup" style={styles.choices}>
              {audiences.map((audience) => {
                const on = audience.key === to;
                return (
                  <Pressable
                    key={audience.key}
                    accessibilityRole="radio"
                    aria-checked={on}
                    onPress={() => onTo(audience.key)}
                    style={[styles.choice, on ? styles.choiceOn : null]}
                  >
                    <View style={styles.choiceWords}>
                      <Text weight="semibold" size="body">
                        {audience.label}
                      </Text>
                      <Text tone="muted" size="small">
                        {audience.line}
                      </Text>
                    </View>
                    <Icon icon={on ? CircleCheck : Circle} tone={on ? "text" : "muted"} />
                  </Pressable>
                );
              })}
            </View>
          </Screen>
        </View>
        <ActionBar
          actions={<Button submit size="large" label={t("community.app.post")} busy={busy} />}
        />
      </View>
    </Form>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
  top: { flexDirection: "row", alignItems: "center", minHeight: theme.target },
  close: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  title: {
    flex: 1,
    fontSize: 19,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontFamily: theme.font.headingFamily,
  },
  section: {
    fontSize: theme.font.sectionHead,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontFamily: theme.font.headingFamily,
  },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  // Two across.
  photo: { flexGrow: 1, flexShrink: 1, flexBasis: "46%", maxWidth: "50%" },
  choices: { gap: theme.space.sm },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.color.surface,
    backgroundColor: theme.color.surface,
  },
  choiceOn: { borderColor: theme.color.primary },
  choiceWords: { flex: 1, minWidth: 0, gap: 2 },
});
