// An open chat's page (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#run): who it
// is with along the top, what was said, and the box to write in along the foot, over the keyboard.
// It opens at the newest message and stays there as more come, unless someone has scrolled up to
// read. It takes the whole phone: the app's tab bar is away while it is open.
import { say } from "@composable-os/client";
import { ArrowUp, ChevronLeft, ImagePlus, X } from "lucide-react-native";
import { type ComponentRef, type ReactNode, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { useBack } from "../native-base/use-back.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";

/** How near the foot still counts as reading the newest. */
const NEAR = 80;

export function ChatPage({
  title,
  line,
  back,
  onBack,
  onAbout,
  children,
  foot,
}: {
  title: string;
  line?: string | null;
  /** Where the way back goes: "Chats". */
  back: string;
  onBack: () => void;
  /** What pressing the title opens: who is in it, alerts, leaving. */
  onAbout?: (() => void) | undefined;
  children: ReactNode;
  foot: ReactNode;
}) {
  useBack(onBack);
  useWholeScreen();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const atFoot = useRef(true);
  // How far down the phone the page starts: the keyboard is measured from the top of the phone.
  const outer = useRef<ComponentRef<typeof View>>(null);
  const [from, setFrom] = useState(0);
  const who = (
    <>
      <Text size="body" weight="semibold" numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {line ? (
        <Text tone="muted" size="small" numberOfLines={1}>
          {line}
        </Text>
      ) : null}
    </>
  );
  return (
    <View
      ref={outer}
      style={styles.page}
      onLayout={() => outer.current?.measureInWindow?.((_x, y) => setFrom(y || 0))}
    >
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={from} style={styles.page}>
        <SafeAreaView style={styles.page}>
          <View style={styles.head}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={say(`Back to ${back}`)}
              onPress={onBack}
              style={styles.back}
            >
              <Icon icon={ChevronLeft} />
            </Pressable>
            {onAbout ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={say(`About ${[title, line].filter(Boolean).join(", ")}`)}
                onPress={onAbout}
                style={styles.who}
              >
                {who}
              </Pressable>
            ) : (
              <View style={styles.who}>{who}</View>
            )}
          </View>
          <ScrollView
            ref={list}
            style={styles.list}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={100}
            // What is above stays still as older messages come in over it.
            maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            onScroll={({ nativeEvent: { contentOffset, layoutMeasurement, contentSize } }) => {
              atFoot.current =
                contentOffset.y + layoutMeasurement.height >= contentSize.height - NEAR;
            }}
            onContentSizeChange={() => {
              if (atFoot.current) list.current?.scrollToEnd({ animated: false });
            }}
            onLayout={() => {
              if (atFoot.current) list.current?.scrollToEnd({ animated: false });
            }}
          >
            {children}
          </ScrollView>
          {foot}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** What a message being written answers, over the box: whose, and what they said. */
export interface Answering {
  name: string;
  words: string;
  onStop: () => void;
}

/** The box to write in and its Send, which is off until there is something to send. */
export function WriteBar({
  label,
  value,
  onChangeText,
  onSend,
  ready,
  answering,
  photo,
  onPhoto,
  problem,
  maxLength,
}: {
  /** "Message Run Club": read out, and shown until something is written. */
  label: string;
  value: string;
  onChangeText: (words: string) => void;
  onSend: () => void;
  /** There are words, or a photo that has gone. */
  ready: boolean;
  answering?: Answering | null | undefined;
  /** A photo added to the message, drawn over the box. */
  photo?: ReactNode;
  /** Opens where a photo is added from. Left out where none may be sent. */
  onPhoto?: (() => void) | undefined;
  /** Why the last one wasn't sent. */
  problem?: string | null | undefined;
  maxLength: number;
}) {
  return (
    <View style={styles.foot}>
      {answering ? (
        <View style={styles.answering}>
          <View style={styles.answeringWords}>
            <Text size="small" weight="semibold" numberOfLines={1}>
              {say(`Replying to ${answering.name}`)}
            </Text>
            <Text size="small" tone="muted" numberOfLines={1}>
              {answering.words}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={say("Stop replying")}
            onPress={answering.onStop}
            style={styles.press}
          >
            <Icon icon={X} />
          </Pressable>
        </View>
      ) : null}
      {photo}
      {problem ? (
        <Text tone="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <View style={styles.write}>
        {onPhoto ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={say("Add a photo")}
            onPress={onPhoto}
            style={styles.press}
          >
            <Icon icon={ImagePlus} />
          </Pressable>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={theme.color.muted}
          keyboardAppearance={theme.dark ? "dark" : "light"}
          multiline
          rows={1}
          maxLength={maxLength}
          value={value}
          onChangeText={onChangeText}
          style={styles.box}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={say("Send")}
          disabled={!ready}
          aria-disabled={!ready}
          onPress={onSend}
          style={[styles.send, ready ? null : styles.sendOff]}
        >
          <Icon icon={ArrowUp} tone={ready ? "onPrimary" : "muted"} />
        </Pressable>
      </View>
    </View>
  );
}

/** In place of the box, for a chat this person can't write in: why. */
export function ClosedBar({ words }: { words: string }) {
  return (
    <View style={[styles.foot, styles.closed]}>
      <Text tone="muted" style={styles.closedWords}>
        {words}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.color.background },
  head: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    paddingRight: theme.space.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.border,
  },
  back: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  who: { flex: 1, minWidth: 0, minHeight: theme.target, justifyContent: "center", gap: 2 },
  list: { flex: 1 },
  content: { flexGrow: 1, padding: theme.space.md, gap: 14 },
  foot: {
    gap: theme.space.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: theme.color.border,
    backgroundColor: theme.color.background,
  },
  closed: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.md },
  closedWords: { textAlign: "center", lineHeight: 19 },
  answering: { flexDirection: "row", alignItems: "center", gap: theme.space.sm },
  answeringWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: theme.color.primary,
  },
  press: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  write: { flexDirection: "row", alignItems: "flex-end", gap: theme.space.sm },
  box: {
    flex: 1,
    minWidth: 0,
    minHeight: theme.target,
    maxHeight: 132,
    paddingHorizontal: theme.space.md,
    paddingTop: 13,
    paddingBottom: 13,
    borderRadius: 24,
    backgroundColor: theme.color.surface,
    color: theme.color.text,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
  },
  send: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.target / 2,
    backgroundColor: theme.color.primary,
  },
  sendOff: { backgroundColor: theme.color.surface },
});
