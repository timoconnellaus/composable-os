// A new post (stage 149): the words, who sees it, and Post. The first time, the house rules come
// before it. Drawn to match .kim/mockups/gym/community/member-app.html (New post); photos are a
// later piece. It holds no data: feed-screen.tsx gives it.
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

export function NewPostView({
  words,
  onWords,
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
              need="required"
              missing={t("community.app.wordsMissing")}
              error={refused ?? null}
              value={words}
              onChangeText={onWords}
              maxLength={2000}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              autoFocus
            />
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
