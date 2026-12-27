// The house rules on a gym's own site, for anyone to read (stage 179): the ones for everywhere,
// then each room's and each class's under its name. Nothing is drawn while there are none, so a
// page can hold it before the first is written.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { BringLines } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { FieldError } from "../ui-field/field.tsx";

export function HouseRules({ bookings }: { bookings: Pick<BookingsHooks, "useHouseRules"> }) {
  const read = bookings.useHouseRules();
  if (read.error && !read.data) return <FieldError>{t("gym.bring.rulesNotLoaded")}</FieldError>;
  const groups = read.data?.groups ?? [];
  if (!groups.length) return null;
  return (
    <section className="grid max-w-xl gap-5" aria-label={t("gym.bring.houseRules")}>
      <h2 className="font-semibold text-xl">{t("gym.bring.houseRules")}</h2>
      {groups.map((group) => (
        <BringLines
          key={group.where ?? "everywhere"}
          label={group.where ?? t("gym.bring.everywhere")}
          lines={group.rules}
        />
      ))}
    </section>
  );
}
