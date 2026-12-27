// The house rules, opened from Account (stage 179): the ones for everywhere, then each room's and
// each class's under its name. Written by hand from the shared phone parts; the drawing behind it
// is the staff's list (.kim/mockups/gym/running/, "warning-1"), as members have none of their own.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { RuleLines } from "../bookings-native-parts/what-to-bring.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Screen } from "../native-base/screen.tsx";

export type HouseRulesHooks = Pick<BookingsHooks, "useHouseRules">;

export function HouseRulesScreen({
  bookings,
  onBack,
}: {
  bookings: HouseRulesHooks;
  onBack: () => void;
}) {
  const read = bookings.useHouseRules();
  return (
    <Screen>
      <BackHeader
        back={t("gym.app.titleAccount")}
        onBack={onBack}
        title={t("gym.bring.houseRules")}
      />
      {read.data?.groups.map((group) => (
        <RuleLines
          key={group.where ?? "everywhere"}
          label={group.where ?? t("gym.bring.everywhere")}
          rules={group.rules}
        />
      ))}
    </Screen>
  );
}
