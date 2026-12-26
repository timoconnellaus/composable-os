// What was said, oldest first (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#run):
// a line for each day, a face and a name beside each person's words, the reader's own across from
// them, and a line where the new ones start. Pressing a message opens what can be done with it. A
// web address in it opens outside the app. It holds no data and no rules.
import {
  type ChatPiece,
  chatPieces,
  dateIn,
  formatClock,
  formatDay,
  say,
} from "@composable-os/client";
import { Heart } from "lucide-react-native";
import { Fragment, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { ChatFace } from "./chat-row.tsx";
import type { KeptMessage } from "./use-kept.ts";

/** One message as drawn, whichever kind of chat it is in. */
export interface ShownMessage {
  id: string;
  words: string | null;
  at: string | null;
  yours: boolean;
  name: string;
  /** One of the business's own people. */
  staff?: boolean;
  /** In place of what was said: who deleted it, or that it is hidden. */
  instead?: string | null;
  answers?: { name: string; words: string } | null;
  likes?: { count: number; mine: boolean } | null;
  photo?: ReactNode;
  /** What a line of the business's says between messages: an admin opened this chat. */
  line?: boolean;
}

interface Where {
  zone?: string | null | undefined;
  locale?: string | undefined;
  now?: Date | undefined;
}

/** "Today", "Yesterday", "Tuesday" this week, else "Tue 1 Dec". */
export function dayOf(iso: string, { zone, locale, now = new Date() }: Where = {}): string {
  const day = dateIn(iso, zone);
  if (day === dateIn(now, zone)) return say("Today");
  const ago = (days: number) => dateIn(new Date(now.getTime() - days * 86_400_000), zone);
  if (day === ago(1)) return say("Yesterday");
  const thisWeek = [2, 3, 4, 5, 6].some((days) => ago(days) === day);
  if (thisWeek) {
    return formatDay(iso, {
      weekday: "long",
      date: false,
      ...(zone ? { zone } : {}),
      ...(locale ? { locale } : {}),
    });
  }
  return formatDay(iso, {
    weekday: "short",
    year: day.slice(0, 4) !== dateIn(now, zone).slice(0, 4),
    ...(zone ? { zone } : {}),
    ...(locale ? { locale } : {}),
  });
}

/** A quiet line across the chat: a day, who is in it, something that happened. */
export function ChatLine({ children }: { children: string }) {
  return (
    <Text tone="muted" size="small" style={styles.day}>
      {children}
    </Text>
  );
}

function Words({ pieces, mine }: { pieces: ChatPiece[]; mine: boolean }) {
  const ink = mine ? styles.mineInk : null;
  return (
    <Text size="body" style={[styles.words, ink]}>
      {pieces.map((piece, i) => {
        const { url } = piece;
        return url ? (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one message, in order.
            key={i}
            accessibilityRole="link"
            style={[styles.link, ink]}
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
          >
            {piece.words}
          </Text>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one message, in order.
          <Fragment key={i}>{piece.words}</Fragment>
        );
      })}
    </Text>
  );
}

function Quoted({ name, words, mine }: { name: string; words: string; mine: boolean }) {
  const ink = mine ? styles.mineInk : null;
  return (
    <View style={[styles.quoted, mine ? styles.quotedMine : null]}>
      <Text size="small" weight="semibold" numberOfLines={1} style={ink}>
        {name}
      </Text>
      <Text size="small" numberOfLines={2} style={ink ?? styles.quotedWords}>
        {words}
      </Text>
    </View>
  );
}

function Message({
  message,
  onPress,
}: {
  message: ShownMessage;
  onPress?: ((message: ShownMessage) => void) | undefined;
}) {
  const { yours, likes, staff } = message;
  if (message.instead) return <ChatLine>{message.instead}</ChatLine>;
  const bubble = (
    <>
      {message.answers ? <Quoted {...message.answers} mine={yours} /> : null}
      {message.photo ? <View style={styles.photo}>{message.photo}</View> : null}
      {message.words ? <Words pieces={chatPieces(message.words)} mine={yours} /> : null}
    </>
  );
  const look = [styles.bubble, yours ? styles.bubbleMine : null];
  const who = staff ? say(`${message.name}, Staff`) : message.name;
  return (
    <View style={[styles.message, yours ? styles.messageMine : null]}>
      {yours ? null : <ChatFace name={message.name} business={staff ?? false} size={32} />}
      <View style={[styles.beside, yours ? styles.besideMine : null]}>
        {yours ? null : (
          <Text tone="muted" size="small" style={styles.name}>
            {message.name}
            {staff ? <Text size="small" weight="semibold">{` ${say("Staff")}`}</Text> : null}
          </Text>
        )}
        {onPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[yours ? say("You") : who, message.words ?? say("Photo")].join(
              ": ",
            )}
            accessibilityHint={say("Shows what you can do with it")}
            onPress={() => onPress(message)}
            style={look}
          >
            {bubble}
          </Pressable>
        ) : (
          <View style={look}>{bubble}</View>
        )}
        {likes?.count ? (
          <View
            style={styles.likes}
            accessible
            accessibilityLabel={likes.count === 1 ? say("1 like") : say(`${likes.count} likes`)}
          >
            <Heart
              size={13}
              strokeWidth={2}
              color={theme.color.primaryText}
              fill={theme.color.primaryText}
            />
            <Text size="small">{String(likes.count)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** One not read back yet, in its place at the end, with what became of it. */
function Kept({
  message,
  onDismiss,
  onAgain,
}: {
  message: KeptMessage;
  onDismiss: (key: string) => void;
  onAgain: () => void;
}) {
  const { state } = message;
  return (
    <View style={[styles.message, styles.messageMine]} testID={`kept-${state}`}>
      <View style={[styles.beside, styles.besideMine]}>
        <View style={[styles.bubble, styles.bubbleMine, state === "sent" ? null : styles.waiting]}>
          <Words pieces={[{ words: message.words || say("Photo") }]} mine />
        </View>
        {state === "sent" ? null : (
          <View style={styles.became} accessibilityLiveRegion="polite">
            <Text size="small" tone={state === "refused" ? "danger" : "muted"} style={styles.said}>
              {state === "refused"
                ? message.said
                : state === "sending"
                  ? say("Sending")
                  : say("Not sent yet. It goes when you have signal.")}
            </Text>
            {state === "sending" ? null : (
              <Pressable
                accessibilityRole="button"
                onPress={() => (state === "refused" ? onDismiss(message.key) : onAgain())}
                style={styles.act}
              >
                <Text size="small" weight="semibold">
                  {state === "refused" ? say("Delete") : say("Try now")}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

export function Messages({
  messages,
  newFrom,
  kept,
  onPress,
  mayPress = () => true,
  onDismiss,
  onAgain,
  ...where
}: {
  /** Oldest first. */
  messages: readonly ShownMessage[];
  /** The first the reader has not seen: the line goes over it. */
  newFrom?: string | null;
  kept?: readonly KeptMessage[];
  onPress?: ((message: ShownMessage) => void) | undefined;
  /** Whether there is anything to do with one: the rest are not presses. */
  mayPress?: (message: ShownMessage) => boolean;
  onDismiss?: (key: string) => void;
  onAgain?: () => void;
} & Where) {
  const { zone } = where;
  let day = "";
  return (
    <>
      {messages.map((message) => {
        const on = message.at ? dateIn(message.at, zone) : day;
        const newDay = on !== day && message.at ? dayOf(message.at, where) : null;
        day = on;
        return (
          <Fragment key={message.id}>
            {newDay ? <ChatLine>{newDay}</ChatLine> : null}
            {newFrom === message.id ? (
              <View style={styles.new}>
                <Text size="small" weight="semibold" style={styles.newWords}>
                  {say("New messages")}
                </Text>
              </View>
            ) : null}
            {message.line ? (
              <ChatLine>{message.words ?? ""}</ChatLine>
            ) : (
              <Message message={message} onPress={mayPress(message) ? onPress : undefined} />
            )}
          </Fragment>
        );
      })}
      {(kept ?? []).map((message) => (
        <Kept
          key={message.key}
          message={message}
          onDismiss={(key) => onDismiss?.(key)}
          onAgain={() => onAgain?.()}
        />
      ))}
    </>
  );
}

/** When it was said, for the sheet over a message: "Tuesday, 6:10 am". */
export const whenOf = (iso: string | null, where: Where = {}): string =>
  iso ? `${dayOf(iso, where)}, ${formatClock(iso, where.zone)}` : "";

const styles = StyleSheet.create({
  day: { textAlign: "center", paddingVertical: theme.space.xs, lineHeight: 18 },
  new: { alignItems: "center", borderTopWidth: 1, borderTopColor: theme.color.primary },
  newWords: { paddingTop: theme.space.xs, color: theme.color.primaryText },
  message: { flexDirection: "row", alignItems: "flex-end", gap: theme.space.sm },
  messageMine: { justifyContent: "flex-end" },
  beside: { maxWidth: "80%", minWidth: 0, gap: 4, alignItems: "flex-start" },
  besideMine: { alignItems: "flex-end" },
  name: { paddingLeft: 13 },
  bubble: {
    maxWidth: "100%",
    minHeight: theme.target,
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 18,
    borderBottomLeftRadius: 5,
    backgroundColor: theme.color.surface,
  },
  bubbleMine: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 5,
    backgroundColor: theme.color.primary,
  },
  waiting: { opacity: 0.75 },
  words: { paddingHorizontal: 13, paddingVertical: 10, lineHeight: 23 },
  mineInk: { color: theme.color.onPrimary },
  link: { textDecorationLine: "underline" },
  photo: { width: 260, maxWidth: "100%", aspectRatio: 4 / 3 },
  quoted: {
    gap: 2,
    marginHorizontal: 10,
    marginTop: 10,
    paddingLeft: theme.space.sm,
    borderLeftWidth: 2,
    borderLeftColor: theme.color.primary,
  },
  quotedMine: { borderLeftColor: theme.color.onPrimary },
  quotedWords: { color: theme.color.muted },
  likes: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginLeft: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  became: { flexDirection: "row", alignItems: "center", gap: theme.space.sm, flexWrap: "wrap" },
  said: { flexShrink: 1 },
  act: { minHeight: theme.target, justifyContent: "center", paddingHorizontal: theme.space.xs },
});
