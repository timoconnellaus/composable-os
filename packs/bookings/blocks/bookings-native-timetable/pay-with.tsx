// What pays for a class, on its page before it is booked (stage 182): only for someone who holds
// more than one thing that can. The row says the one the host would use, whose uses end first; it
// opens the others to pick from. Drawn as "Pays with" of a one to one is.
import { type BookingsHooks, payOptionWords, usePaying } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import type { ClassViewProps } from "./class-view.tsx";

export function usePayWithRow(
  bookings: Partial<Pick<BookingsHooks, "usePayWith">>,
  asked: { classId: string; forPersonId?: string | undefined; zone: string | null } | null,
) {
  const paying = usePaying({ useState }, bookings, asked);
  const [open, setOpen] = useState(false);
  const { chosen, options } = paying;
  const nameOf = (one: { title: string | null }) => one.title ?? t("gym.payWith.label");
  const rows: NonNullable<ClassViewProps["rows"]> =
    chosen && options.length
      ? [
          {
            label: t("gym.payWith.label"),
            line: nameOf(chosen),
            onPress: () => setOpen(true),
          },
        ]
      : [];
  return {
    holderFor: paying.holderFor,
    /** What would pay for it, by name; null when that is not known. */
    title: chosen?.title ?? null,
    /** On the class's page, under its facts. */
    rows,
    sheet: (
      <Sheet
        open={open && options.length > 0}
        title={t("gym.payWith.pick")}
        onClose={() => setOpen(false)}
      >
        <List>
          {options.map((one, i) => (
            <OptionRow
              key={one.id}
              title={nameOf(one)}
              detail={payOptionWords(one, asked?.zone ?? null)}
              hasDetail={Boolean(payOptionWords(one, asked?.zone ?? null))}
              selected={one.id === chosen?.id}
              divider={i > 0}
              onPress={() => {
                paying.pick(one.id);
                setOpen(false);
              }}
            />
          ))}
        </List>
      </Sheet>
    ),
  };
}
