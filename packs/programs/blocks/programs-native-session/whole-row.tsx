// The whole workout's result on the session and on the session done (stage 172): what they got, or
// last time's while there is none yet. Pressing it opens its form (result-form.tsx). Written by
// hand from the shared phone parts and the drawing in .kim/mockups/gym/tests-scans-goals (ADR
// 1770). It holds no state: session-screen.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";

export interface WholeRow {
  /** "Your result", or "Add your result". */
  title: string;
  /** "Last time 8:42 · 43 kg · As written". */
  detail: string;
  /** "8:21"; none when there is no result yet. */
  value: string | null;
  onPress: () => void;
}

export function WholeWorkout({ title, detail, value, onPress }: WholeRow) {
  return (
    <>
      <GroupHeading label={t("gym.results.wholeWorkout")} hasCount={false} />
      <List>
        <ItemRow
          title={title}
          hasDetail={Boolean(detail)}
          detail={detail}
          hasStatus={false}
          value={value}
          onPress={onPress}
        />
      </List>
    </>
  );
}
