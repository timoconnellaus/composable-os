// What can be done with one message (stage 159; the mock-up
// .kim/mockups/gym/community/member-app.html#run, a message pressed): who said it and when, then a row
// for each thing. A web address in it has a row of its own, as a screen reader hears the whole
// message as one press.
import { chatPieces, say } from "@composable-os/client";
import { ExternalLink } from "lucide-react-native";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Icon, type LucideIcon } from "../native-base/icon.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import type { ShownMessage } from "./messages.tsx";

export interface SheetOption {
  key: string;
  label: string;
  line?: string | undefined;
  icon?: LucideIcon | undefined;
  danger?: boolean | undefined;
  /** For one of a few to choose from: the one chosen. */
  chosen?: boolean | undefined;
  onPress: () => void;
}

export function OptionList({ options }: { options: readonly SheetOption[] }) {
  return (
    <View>
      {options.map((option) => (
        <Pressable
          key={option.key}
          accessibilityRole={option.chosen === undefined ? "button" : "radio"}
          {...(option.chosen === undefined ? {} : { "aria-checked": option.chosen })}
          onPress={option.onPress}
          style={styles.option}
        >
          {option.icon ? (
            <Icon icon={option.icon} tone={option.danger ? "danger" : "text"} />
          ) : null}
          <View style={styles.words}>
            <Text
              size="body"
              weight={option.chosen === false ? "regular" : "semibold"}
              tone={option.danger ? "danger" : "default"}
            >
              {option.label}
            </Text>
            {option.line ? (
              <Text tone="muted" size="small">
                {option.line}
              </Text>
            ) : null}
          </View>
          {option.chosen ? <View style={styles.dot} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function MessageSheet({
  message,
  when,
  options,
  problem,
  onClose,
}: {
  /** The message pressed; null while the sheet is away. */
  message: ShownMessage | null;
  when: string;
  options: readonly SheetOption[];
  /** Why the last press didn't work. */
  problem?: string | null;
  onClose: () => void;
}) {
  const links = message?.words
    ? chatPieces(message.words).flatMap((piece) => (piece.url ? [piece.url] : []))
    : [];
  return (
    <Sheet
      open={message !== null}
      title={message?.yours ? say("You") : (message?.name ?? "")}
      onClose={onClose}
    >
      <Text tone="muted" size="small" style={styles.when}>
        {when}
      </Text>
      {problem ? <Text tone="danger">{problem}</Text> : null}
      <OptionList
        options={[
          ...[...new Set(links)].map((url) => ({
            key: url,
            label: say(`Open ${url.replace(/^https?:\/\//i, "")}`),
            icon: ExternalLink,
            onPress: () => {
              onClose();
              void Linking.openURL(url).catch(() => undefined);
            },
          })),
          ...options,
        ]}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  when: { marginTop: -theme.space.xs, paddingBottom: theme.space.sm },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    borderTopWidth: 1,
    borderTopColor: theme.color.border,
  },
  words: { flex: 1, minWidth: 0, gap: 2, paddingVertical: theme.space.sm },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.color.primary },
});
