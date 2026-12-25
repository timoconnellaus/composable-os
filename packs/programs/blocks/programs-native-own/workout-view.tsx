// A workout under way, or one being set up (stage 143): each exercise a card with its sets, last
// time beside each, the numbers typed and a round tick; a set added, exercises added and dragged
// into order; the rest counting along the foot, and the way to finish. Written by hand from the
// agreed mock-up (.kim/mockups/gym/own-workouts, "Record your own workout" and "Set one up for
// tomorrow"; ADR 1770). It holds only where a card is while it is dragged: own-flow.tsx gives it
// the rest.

import type { OwnField } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { GripVertical } from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Banner } from "../native-base/notice.tsx";
import { RestBar, type RestBarAction } from "../native-base/rest-bar.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { OwnSetHead, OwnSetRow, type OwnSetRowProps } from "./own-parts.tsx";

export interface WorkoutCard {
  id: string;
  name: string;
  fields: readonly OwnField[];
  sets: Pick<OwnSetRowProps, "last" | "fields" | "done">[];
  onEdit: (set: number, field: OwnField, text: string) => void;
  onTick?: ((set: number) => void) | undefined;
  /** Left out at the most sets an exercise holds. */
  onAddSet?: (() => void) | undefined;
  /** Left out with one set left. */
  onDropSet?: (() => void) | undefined;
}

export interface WorkoutViewProps {
  title: string;
  /** The time so far, "12:30"; the words under the title when one is being set up. */
  line?: string | null;
  /** Said over the exercises: no signal, or what the host refused. */
  note?: { tone: "quiet" | "attention"; message: string } | null;
  /** While one is set up: its name and its day. */
  setUp?: ReactNode;
  cards: WorkoutCard[];
  onMove: (id: string, to: number) => void;
  onAdd: () => void;
  rest?: { clock: string; share: number; actions: RestBarAction[] } | null;
  /** The button along the foot; `main` draws it in the brand's colour. */
  foot: { label: string; onPress: () => void; main: boolean };
  /** Deletes it, with an undo or a question of its own. */
  onDelete?: (() => void) | undefined;
  onBack: () => void;
}

export function WorkoutView({
  title,
  line,
  note,
  setUp,
  cards,
  onMove,
  onAdd,
  rest,
  foot,
  onDelete,
  onBack,
}: WorkoutViewProps) {
  const drag = useDragOrder(cards, onMove);
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.training.training")}
            onBack={onBack}
            title={title}
            line={line ?? null}
          />
          {note ? <Banner tone={note.tone} message={note.message} /> : null}
          {setUp}
          {cards.map((card, at) => (
            <View
              key={card.id}
              onLayout={(event) => drag.measured(card.id, event.nativeEvent.layout.height)}
              style={[styles.card, drag.lifted(card.id)]}
            >
              <View style={styles.cardTop}>
                <Text accessibilityRole="header" style={styles.name}>
                  {card.name}
                </Text>
                {cards.length > 1 ? (
                  <View
                    accessible
                    accessibilityRole="adjustable"
                    accessibilityLabel={t("gym.own.move", { name: card.name })}
                    aria-valuenow={at + 1}
                    aria-valuemin={1}
                    aria-valuemax={cards.length}
                    aria-valuetext={t("gym.own.moveAt", { at: at + 1, of: cards.length })}
                    // A screen reader's swipe up or down moves it a place.
                    accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
                    onAccessibilityAction={(event) =>
                      onMove(card.id, at + (event.nativeEvent.actionName === "increment" ? 1 : -1))
                    }
                    style={styles.grip}
                    {...drag.handle(card.id)}
                  >
                    <Icon icon={GripVertical} tone="muted" />
                  </View>
                ) : null}
              </View>
              <OwnSetHead fields={card.fields} ticks={Boolean(card.onTick)} />
              {card.sets.map((set, n) => (
                <OwnSetRow
                  // biome-ignore lint/suspicious/noArrayIndexKey: a set is its place.
                  key={n}
                  n={n + 1}
                  exerciseName={card.name}
                  last={set.last}
                  fields={set.fields}
                  done={set.done}
                  onEdit={(field, text) => card.onEdit(n, field, text)}
                  {...(card.onTick ? { onTick: () => card.onTick?.(n) } : {})}
                />
              ))}
              <View style={styles.setPresses}>
                {card.onAddSet ? (
                  <Small
                    label={t("gym.own.addSet")}
                    said={t("gym.own.addSetTo", { name: card.name })}
                    onPress={card.onAddSet}
                  />
                ) : null}
                {card.onDropSet ? (
                  <Small
                    quiet
                    label={t("gym.own.dropSet")}
                    said={t("gym.own.dropSetFrom", { name: card.name })}
                    onPress={card.onDropSet}
                  />
                ) : null}
              </View>
            </View>
          ))}
          {cards.length ? <Button quiet label={t("gym.own.addExercises")} onPress={onAdd} /> : null}
          {onDelete ? (
            <Button destructive label={t("gym.own.deleteWorkout")} onPress={onDelete} />
          ) : null}
        </Screen>
      </View>
      {rest ? (
        <View style={styles.rest}>
          <RestBar
            label={t("gym.own.rest")}
            clock={rest.clock}
            share={rest.share}
            actions={rest.actions}
          />
        </View>
      ) : null}
      <ActionBar
        actions={
          <Button label={foot.label} quiet={!foot.main} size="large" onPress={foot.onPress} />
        }
      />
    </View>
  );
}

function Small({
  label,
  said,
  quiet = false,
  onPress,
}: {
  label: string;
  said: string;
  quiet?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={onPress}
      style={styles.small}
    >
      <Text weight="semibold" tone={quiet ? "muted" : "default"}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Dragging a card by its grip: it follows the finger, and is put where it is let go, past every
 * card it was taken more than half way over.
 */
function useDragOrder(cards: readonly { id: string }[], onMove: (id: string, to: number) => void) {
  const heights = useRef(new Map<string, number>());
  const from = useRef(0);
  const [drag, setDrag] = useState<{ id: string; by: number } | null>(null);
  const place = (id: string, by: number) => {
    const at = cards.findIndex((c) => c.id === id);
    const step = by < 0 ? -1 : 1;
    let left = Math.abs(by);
    let to = at;
    for (let next = at + step; cards[next]; next += step) {
      const height = (heights.current.get(cards[next]?.id ?? "") ?? 0) + theme.space.md;
      if (left < height / 2) break;
      left -= height;
      to = next;
    }
    return to;
  };
  return {
    measured: (id: string, height: number) => void heights.current.set(id, height),
    lifted: (id: string) =>
      drag?.id === id
        ? {
            transform: [{ translateY: drag.by }],
            zIndex: 1,
            borderColor: theme.color.muted,
            boxShadow: theme.shadow.notice,
          }
        : null,
    handle: (id: string) => ({
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderGrant: (event: { nativeEvent: { pageY: number } }) => {
        from.current = event.nativeEvent.pageY;
        setDrag({ id, by: 0 });
        // Android: the page behind does not take the drag for a scroll.
        return true;
      },
      onResponderMove: (event: { nativeEvent: { pageY: number } }) =>
        setDrag({ id, by: event.nativeEvent.pageY - from.current }),
      onResponderTerminationRequest: () => false,
      onResponderTerminate: () => setDrag(null),
      onResponderRelease: (event: { nativeEvent: { pageY: number } }) => {
        setDrag(null);
        const to = place(id, event.nativeEvent.pageY - from.current);
        if (cards[to]?.id !== id) onMove(id, to);
      },
    }),
  };
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    alignItems: "stretch",
    flex: 1,
    overflow: "hidden",
    backgroundColor: theme.color.background,
  },
  page: { flex: 1, minHeight: 0 },
  rest: { paddingHorizontal: theme.space.md, paddingBottom: theme.space.sm },
  card: {
    alignSelf: "stretch",
    paddingHorizontal: 12,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.xs,
    borderRadius: theme.radius * 1.5,
    borderWidth: 1,
    borderColor: theme.color.surface,
    backgroundColor: theme.color.surface,
  },
  cardTop: { flexDirection: "row", alignItems: "center", minHeight: theme.target },
  name: { flex: 1, fontSize: theme.font.heading, lineHeight: 23, fontWeight: "700" },
  grip: {
    width: theme.target,
    height: theme.target,
    marginRight: -theme.space.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  setPresses: { flexDirection: "row", justifyContent: "space-between" },
  small: { minHeight: theme.target, minWidth: theme.target, justifyContent: "center" },
});
