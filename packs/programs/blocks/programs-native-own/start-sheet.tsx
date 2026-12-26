// The sheets over Training (stage 143): how to start a workout, and the weekly goal's number.
// Written by hand from the agreed mock-up (.kim/mockups/gym/own-workouts, "Start a workout";
// ADR 1770). They hold no state.
import { t } from "@composable-os/pack-programs/messages";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";

export interface StartSheetProps {
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onSetUp: () => void;
  /** To do again, newest first: "Lower body", "Sat 30 Jan". */
  again: { id: string; name: string; day: string; onPress: () => void }[];
}

export function StartSheet({ open, onClose, onNew, onSetUp, again }: StartSheetProps) {
  return (
    <Sheet open={open} title={t("gym.own.start")} onClose={onClose}>
      <List>
        <ItemRow
          title={t("gym.own.newWorkout")}
          detail={t("gym.own.newWorkoutLine")}
          hasStatus={false}
          divider={false}
          onPress={onNew}
        />
        <ItemRow
          title={t("gym.own.setUp")}
          detail={t("gym.own.setUpLine")}
          hasStatus={false}
          divider
          onPress={onSetUp}
        />
      </List>
      {again.length ? (
        <>
          <GroupHeading label={t("gym.own.doAgain")} hasCount={false} />
          <List>
            {again.map((row, i) => (
              <ItemRow
                key={row.id}
                title={row.name}
                hasDetail={Boolean(row.day)}
                detail={row.day}
                hasStatus={false}
                divider={i > 0}
                onPress={row.onPress}
              />
            ))}
          </List>
        </>
      ) : null}
    </Sheet>
  );
}

/** How many workouts a week they go for. */
export function GoalSheet({
  open,
  perWeek,
  onPick,
  onClose,
}: {
  open: boolean;
  perWeek: number;
  onPick: (perWeek: number) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} title={t("gym.own.goalTitle")} onClose={onClose}>
      <List>
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <OptionRow
            key={n}
            title={t("gym.own.goalPick", { count: n })}
            hasDetail={false}
            selected={n === perWeek}
            divider={n > 1}
            onPress={() => onPick(n)}
          />
        ))}
      </List>
      <Text size="small" tone="muted">
        {t("gym.own.goalMore")}
      </Text>
    </Sheet>
  );
}
