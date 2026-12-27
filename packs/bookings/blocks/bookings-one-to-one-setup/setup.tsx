// One to ones, set up by staff under Class settings: each one there is, and whether customers can
// book it. Pressing one opens it to change (edit.tsx). Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "set-up-a-one-to-one").
import type { ScreenLinks } from "@composable-os/client";
import type {
  BookingsHooks,
  OneToOneSetupService,
  OneToOneSetup as Setup,
} from "@composable-os/pack-bookings/client";
import { lengthsAndPrice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import type { LocationHooks } from "./at-locations.tsx";
import { blankDraft, type Draft, draftOf } from "./draft.ts";
import { EditOneToOne } from "./edit.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useOneToOneSetup" | "useOneToOneSave" | "useCurrency" | "useNeedsChoices"
> &
  LocationHooks;

/** Who can book it, and what stops them. */
function standing(service: OneToOneSetupService, setup: Setup): string {
  if (!service.offered) return t("gym.setUp.notOffered");
  if (!service.staff.length) return t("gym.setUp.nobodyGives");
  if (!service.online) return t("gym.setUp.staffBook");
  const ready = service.staff.some(
    (s) => setup.staffMembers.find((m) => m.id === s.staffMemberId)?.hours,
  );
  return t(ready ? "gym.setUp.membersBook" : "gym.setUp.noHoursYet");
}

export function OneToOneSetup({ bookings, links }: { bookings: Hooks; links?: ScreenLinks }) {
  const setup = bookings.useOneToOneSetup();
  const currency = bookings.useCurrency().data?.baseCurrency ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);
  if (setup.error) {
    return (
      <div className="grid justify-items-start gap-3 p-4 sm:p-6">
        <FieldError>{t("gym.setUp.notRead")}</FieldError>
        <Button type="button" variant="outline" onClick={() => void setup.refetch?.()}>
          {t("gym.oneToOne.tryAgain")}
        </Button>
      </div>
    );
  }
  if (!setup.data) {
    return <PageSkeleton shape="table" label={t("gym.oneToOne.title")} className="p-4 sm:p-6" />;
  }
  if (draft) {
    return (
      <EditOneToOne
        bookings={bookings}
        links={links}
        setup={setup.data}
        currency={currency}
        start={draft}
        onBack={() => {
          setDraft(null);
          void setup.refetch?.();
        }}
      />
    );
  }
  const add = (
    <Button type="button" className="max-md:h-11" onClick={() => setDraft(blankDraft())}>
      <PlusIcon aria-hidden />
      {t("gym.setUp.add")}
    </Button>
  );
  const { services } = setup.data;
  return (
    <div>
      <PageHeader title={t("gym.oneToOne.title")} actions={services.length ? add : undefined} />
      <div className="px-4 py-4 sm:px-6">
        {services.length ? (
          <ul className="grid gap-2">
            {services.map((s) => (
              <li key={s.id}>
                <ItemButton className="flex-nowrap" onClick={() => setDraft(draftOf(s))}>
                  <ItemContent>
                    <ItemTitle>{s.title}</ItemTitle>
                    <ItemDescription>
                      {[lengthsAndPrice(s, currency), standing(s, setup.data as Setup)].join(" · ")}
                    </ItemDescription>
                  </ItemContent>
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </ItemButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t("gym.setUp.none")}
            description={t("gym.setUp.noneLine")}
            action={add}
          />
        )}
      </div>
    </div>
  );
}
