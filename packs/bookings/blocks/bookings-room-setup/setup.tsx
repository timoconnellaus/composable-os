// Rooms, set up by staff under Class settings: each room there is, what it is for, when it is open
// and how much it is booked. Pressing one opens it to change (edit.tsx). Follows the owner's
// drawing (.kim/mockups/gym/plans/gym.html, "Rooms"). Which plans include a room is the Memberships
// pack's to say, asked only where it is installed.
import type { ScreenLinks } from "@composable-os/client";
import {
  agesLine,
  type BookingsHooks,
  type RoomSetupRoom,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { blankDraft, type Draft, draftOf } from "./draft.ts";
import { EditRoom } from "./edit.tsx";

export interface RoomPlan {
  id: string;
  title: string;
  onSale: boolean;
  roomIds: string[];
  /** Room bookings a week, over all its rooms; null: any number. */
  uses: number | null;
}

/** What it asks of the Memberships pack: its hooks (`usesIfInstalled`), by what they answer. */
export interface PlanHooks {
  useRoomPlans(): {
    data?: { plans: RoomPlan[] } | undefined;
    error: unknown;
    refetch?: (() => unknown) | undefined;
  };
  useRoomPlansSave(): {
    mutateAsync(input: {
      roomId: string;
      plans: { id: string; uses: number | null }[];
    }): Promise<{ plans: RoomPlan[] }>;
    isPending: boolean;
  };
}

export type RoomSetupHooks = Pick<
  BookingsHooks,
  "useRoomSetup" | "useRoomSave" | "useNeedsChoices"
> &
  Partial<Pick<BookingsHooks, "useRoomHours" | "useRoomHoursSave">>;

interface Props {
  bookings: RoomSetupHooks;
  memberships?: PlanHooks;
  links?: ScreenLinks;
  mediaUrl?: (id: string, width: number) => string;
}

/** Where there are no plans, or nobody may set hours here: nothing to ask. */
const NOTHING = { data: undefined, error: null, refetch: undefined };

const HOURS = {
  business: "gym.roomSetUp.hoursBusiness",
  staffed: "gym.roomSetUp.hoursStaffed",
  own: "gym.roomSetUp.hoursOwn",
} as const;

/** "Harbour Road · Booked whole · 30 or 45 minutes · 16 and over · Same as the gym". */
function roomRow(room: RoomSetupRoom, locations: readonly { id: string; name: string }[]): string {
  const lengths = room.lengths.map((l) => l.minutes);
  const last = lengths.at(-1);
  const long =
    last === undefined
      ? ""
      : `${lengths.length > 1 ? `${lengths.slice(0, -1).join(", ")} or ` : ""}${last} minutes`;
  return [
    locations.find((l) => l.id === room.location)?.name ?? "",
    room.bookable
      ? t(room.byPlace ? "gym.roomSetUp.byPlaceRow" : "gym.roomSetUp.wholeRow")
      : t("gym.roomSetUp.classesOnly"),
    room.bookable ? long : "",
    room.agesFrom === null && room.agesTo === null
      ? ""
      : agesLine({ from: room.agesFrom, to: room.agesTo, in: room.agesIn }),
    t(HOURS[room.hours]),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function RoomSetup({ bookings, memberships, links, mediaUrl }: Props) {
  const setup = bookings.useRoomSetup();
  const hours = bookings.useRoomHours?.() ?? NOTHING;
  const plans = memberships?.useRoomPlans() ?? NOTHING;
  const [draft, setDraft] = useState<Draft | null>(null);
  if (setup.error) {
    return (
      <div className="grid justify-items-start gap-3 p-4 sm:p-6">
        <FieldError>{t("gym.roomSetUp.notRead")}</FieldError>
        <Button type="button" variant="outline" onClick={() => void setup.refetch?.()}>
          {t("gym.oneToOne.tryAgain")}
        </Button>
      </div>
    );
  }
  // A room is not opened until its hours and plans are read, so none is saved as if it had none.
  const waits =
    (bookings.useRoomHours && !hours.data && !hours.error) ||
    (memberships && !plans.data && !plans.error);
  if (!setup.data || waits) {
    return (
      <div className="p-4 sm:p-6">
        <Loading />
      </div>
    );
  }
  if (draft) {
    return (
      <EditRoom
        bookings={bookings}
        {...(memberships ? { memberships } : {})}
        {...(links ? { links } : {})}
        {...(mediaUrl ? { mediaUrl } : {})}
        plans={plans.data?.plans ?? null}
        // Set here only by someone who read them.
        setsHours={Boolean(hours.data && bookings.useRoomHoursSave)}
        currency={setup.data.currency}
        locations={setup.data.locations}
        start={draft}
        onBack={() => {
          setDraft(null);
          void setup.refetch?.();
          void hours.refetch?.();
          void plans.refetch?.();
        }}
      />
    );
  }
  const { rooms, locations } = setup.data;
  const add = (
    <Button
      type="button"
      className="max-md:h-11"
      onClick={() => setDraft(blankDraft(locations[0]?.id))}
    >
      <PlusIcon aria-hidden />
      {t("gym.roomSetUp.add")}
    </Button>
  );
  const open = (room: RoomSetupRoom) =>
    setDraft(
      draftOf(
        room,
        hours.data?.things.find((x) => x.object === "bookings.room" && x.id === room.id)?.own ??
          null,
        (plans.data?.plans ?? [])
          .filter((p) => p.roomIds.includes(room.id))
          .map(({ id, uses }) => ({ id, uses })),
      ),
    );
  return (
    <div>
      <PageHeader title={t("gym.room.title")} actions={rooms.length ? add : undefined} />
      <div className="px-4 py-4 sm:px-6">
        {rooms.length ? (
          <ul className="grid gap-2">
            {rooms.map((room) => (
              <li key={room.id}>
                <ItemButton className="flex-nowrap" onClick={() => open(room)}>
                  <ItemContent>
                    <ItemTitle>{room.name}</ItemTitle>
                    <ItemDescription>{roomRow(room, locations)}</ItemDescription>
                  </ItemContent>
                  {room.bookable ? (
                    <span className="shrink-0 text-muted-foreground text-sm max-sm:hidden">
                      {t("gym.roomSetUp.bookingsWeek", { count: room.soon })}
                    </span>
                  ) : null}
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </ItemButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t("gym.roomSetUp.none")}
            description={t("gym.roomSetUp.noneLine")}
            action={add}
          />
        )}
      </div>
    </div>
  );
}
