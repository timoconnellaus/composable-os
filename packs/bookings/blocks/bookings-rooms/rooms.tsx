// The rooms a member can book on a business's website, then their own bookings coming up. The same
// steps, words and answers as the phone app's. A page the site links to, and a section of My
// account for whoever has booked one.
import type { BookingsHooks, MyRoom } from "@composable-os/pack-bookings/client";
import {
  nextFreeLabel,
  roomBookedLine,
  roomFits,
  roomSpan,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import type { OneToOneAgreements } from "../bookings-one-to-ones/book-one-to-one.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { BookRoom, type BookRoomHooks } from "./book-room.tsx";
import { MyRoomPage } from "./my-room.tsx";

export interface RoomsProps {
  bookings: BookRoomHooks &
    Pick<BookingsHooks, "useRooms" | "useMyRooms" | "useCancelRoom" | "useMoveRoom">;
  /** For what must be agreed to before booking (a waiver): asked on the way. */
  agreements?: OneToOneAgreements;
  /** A picture of the business's media library, at a width. Without it there is none. */
  mediaUrl?: (id: string, width: number) => string;
}

/** What is open over the list: booking one, or one already booked. */
type Opened = { book: string } | { mine: string };

export function Rooms({ bookings, agreements, mediaUrl }: RoomsProps) {
  const offered = bookings.useRooms();
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Theirs and their children's in one list: a parent has one place to look.
  const mine = bookings.useMyRooms({ everyone: true });
  const cancel = bookings.useCancelRoom();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [notice, setNotice] = useState<{ message: string; undo?: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const reload = () => {
    void mine.refetch?.();
    void offered.refetch?.();
  };
  const say = (message: string, undo?: string | null) => {
    setOpened(null);
    setProblem(null);
    setNotice(undo ? { message, undo } : { message });
    reload();
  };

  /** Takes back one just booked. */
  async function undo(roomBookingId: string) {
    setNotice(null);
    try {
      const answer = await cancel.mutateAsync({ roomBookingId });
      if (answer.result === "refused") setProblem(answer.message);
      reload();
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  const rooms = offered.data?.rooms ?? [];
  const theirs = mine.data?.rooms ?? [];
  const nameOf = (one: MyRoom) =>
    people.find((p) => p.personId === one.personId && !p.self)?.name ?? null;

  const room = opened && "book" in opened && rooms.find((r) => r.id === opened.book);
  if (room) {
    return (
      <BookRoom
        key={room.id}
        bookings={bookings}
        agreements={agreements}
        room={room}
        mediaUrl={mediaUrl}
        onBack={() => setOpened(null)}
        // One that starts too soon to be cancelled has nothing to undo: the check said so.
        onBooked={(made, forName) =>
          say(roomBookedLine(made, forName), made.freeUntil ? made.roomBookingId : null)
        }
      />
    );
  }
  const one = opened && "mine" in opened && theirs.find((o) => o.id === opened.mine);
  if (one) {
    return (
      <MyRoomPage
        key={one.id}
        bookings={bookings}
        one={one}
        forName={nameOf(one)}
        currency={mine.data?.currency ?? null}
        onBack={() => setOpened(null)}
        onChanged={(said) => say(said)}
        onStale={reload}
      />
    );
  }

  const open = (next: Opened) => {
    setNotice(null);
    setProblem(null);
    setOpened(next);
  };
  const undoes = notice?.undo;
  return (
    <section className="grid max-w-xl gap-6" aria-label={t("gym.room.title")}>
      {problem ? <FieldError>{problem}</FieldError> : null}
      {notice ? (
        <div
          role="status"
          className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-4 py-1"
        >
          {notice.message}
          {undoes ? (
            <Button type="button" variant="link" size="touch" onClick={() => void undo(undoes)}>
              {t("gym.app.undo")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {offered.error ? (
        <CouldNotLoad onAgain={() => void offered.refetch?.()} />
      ) : !offered.data ? (
        <Loading />
      ) : rooms.length ? (
        <ul className="grid gap-2">
          {rooms.map((r) => (
            <li key={r.id}>
              <ItemButton className="flex-nowrap" onClick={() => open({ book: r.id })}>
                {r.photo && mediaUrl ? (
                  <img
                    src={mediaUrl(r.photo.media, 320)}
                    alt=""
                    className="h-14 w-20 shrink-0 rounded-md object-cover"
                  />
                ) : null}
                <ItemContent>
                  <ItemTitle>{r.name}</ItemTitle>
                  <ItemDescription className="line-clamp-none">{roomFits(r)}</ItemDescription>
                </ItemContent>
                <span className={r.next ? "font-medium text-sm" : "text-muted-foreground text-sm"}>
                  {nextFreeLabel(r.next, offered.data?.timeZone ?? null)}
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </ItemButton>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t("gym.room.none")} description={t("gym.room.noneLine")} />
      )}
      {theirs.length ? (
        <div className="grid gap-2">
          <h3 className="font-medium text-sm">{t("gym.oneToOne.comingUp")}</h3>
          <ul className="grid gap-2">
            {theirs.map((o) => {
              const forName = nameOf(o);
              return (
                <li key={o.id}>
                  <ItemButton className="flex-nowrap" onClick={() => open({ mine: o.id })}>
                    <ItemContent>
                      <ItemTitle>{roomSpan(o, o.timeZone)}</ItemTitle>
                      <ItemDescription>
                        {[
                          whereLabel(o),
                          forName ? t("gym.oneToOne.forName", { name: forName }) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </ItemDescription>
                    </ItemContent>
                    <ChevronRightIcon
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </ItemButton>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
