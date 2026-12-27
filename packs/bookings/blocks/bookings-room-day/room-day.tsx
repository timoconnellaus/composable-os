// One day of the rooms at the desk: every room side by side on an hour scale, or one of them, with
// who has it, the classes in it and the times it is kept for something else. Follows the owner's
// drawing (.kim/mockups/gym/plans/gym.html, "Sauna"). A booking, a kept time or an empty one is
// pressed; "Block a time" and "Book someone in" open beside the day.
import { addDays, formatClockRange, type ScreenLinks } from "@composable-os/client";
import {
  type BookingsHooks,
  dayHeading,
  dayItemLine,
  placeOnDay,
  type RoomDayItem,
  type RoomDayView,
  type RoomOnDay,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { HourCalendar, type HourItem } from "../bookings-staff-timetable/hour-calendar.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SideDock } from "../ui-side-dock/side-dock.tsx";
import { cn } from "../ui-utils/utils.ts";
import { BlockTime } from "./block-time.tsx";
import { BookIn } from "./book-in.tsx";
import { OneOnDay } from "./one-on-day.tsx";

export type RoomDayHooks = Pick<
  BookingsHooks,
  | "useRoomDay"
  | "useRoomSlots"
  | "useRoomFor"
  | "useRoomMoveFor"
  | "useRoomCancelFor"
  | "useRoomPaid"
  | "useGearPaid"
  | "useRoomBlock"
  | "useRoomUnblock"
  | "useFindPeople"
>;

type Placed = HourItem & { item: RoomDayItem };
type Panel =
  | { kind: "book"; roomId: string; time: string }
  | { kind: "block"; roomId: string }
  | { kind: "item"; roomId: string; item: RoomDayItem };

const EVERY = "all";

function placed(room: RoomOnDay, day: RoomDayView): Placed[] {
  return room.items.map((item, i) => ({
    at: item.id ?? `${room.id}-${i}`,
    ...placeOnDay(item, day.date, day.timeZone),
    item,
  }));
}

const nameOf = (item: RoomDayItem) => item.title || t("gym.roomDay.busy");

export function RoomDay({
  bookings,
  links,
  recordId,
}: {
  bookings: RoomDayHooks;
  links?: ScreenLinks;
  /** The room it is opened on. */
  recordId?: string;
}) {
  // Null until another day is chosen: today is the host's to say.
  const [date, setDate] = useState<string | null>(null);
  const [roomId, setRoomId] = useState(recordId ?? EVERY);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const read = bookings.useRoomDay(date ? { date } : {});
  const day = read.data;
  if (read.error || !day) {
    return (
      <div>
        <PageHeader title={t("gym.room.title")} />
        <div className="px-4 py-4 sm:px-6">
          {read.error ? (
            <CouldNotLoad onAgain={() => void read.refetch?.()} />
          ) : (
            <Loading shape="calendar" />
          )}
        </div>
      </div>
    );
  }
  if (!day.rooms.length) {
    return (
      <div>
        <PageHeader title={t("gym.room.title")} />
        <EmptyState
          title={t("gym.roomDay.noRooms")}
          description={t("gym.roomDay.noRoomsLine")}
          action={
            links ? (
              <Button asChild className="max-md:h-11">
                <a href={links.screen("roomSetup")}>{t("gym.roomDay.setUp")}</a>
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }
  const one = day.rooms.find((r) => r.id === roomId) ?? null;
  const rooms = one ? [one] : day.rooms;
  const first = one ?? day.rooms.find((r) => r.bookable) ?? day.rooms[0];
  const columns = rooms.map((r) => ({
    name: whereLabel({ room: r.name, location: r.location }),
    head: whereLabel({ room: r.name, location: r.location }),
    long: whereLabel({ room: r.name, location: r.location }),
    // The column's own key: here a room, where the timetable's is a date.
    date: r.id,
    times: placed(r, day),
  }));
  const all = columns.flatMap((c) => c.times);
  const go = (next: string) => {
    setDate(next);
    setPanel(null);
    setSaid(null);
  };
  const open = (next: Panel) => {
    setSaid(null);
    setPanel(next);
  };
  const done = (words: string) => {
    setPanel(null);
    setSaid(words);
    void read.refetch?.();
  };
  const inPanel = panel ? day.rooms.find((r) => r.id === panel.roomId) : undefined;
  const count = rooms.reduce((n, r) => n + r.items.filter((i) => i.kind === "booking").length, 0);
  return (
    <section aria-label={t("gym.room.title")}>
      <SideDock scrolls>
        <PageHeader
          title={one?.name ?? t("gym.room.title")}
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                className="max-md:h-11"
                onClick={() => first && open({ kind: "block", roomId: first.id })}
              >
                {t("gym.roomDay.blockTime")}
              </Button>
              <Button
                type="button"
                className="max-md:h-11"
                onClick={() => first && open({ kind: "book", roomId: first.id, time: "" })}
              >
                <PlusIcon aria-hidden />
                {t("gym.roomDay.bookSomeone")}
              </Button>
            </>
          }
        />
        <div className="flex flex-col gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="max-md:size-11"
              aria-label={t("gym.roomDay.previous")}
              onClick={() => go(addDays(day.date, -1))}
            >
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="max-md:size-11"
              aria-label={t("gym.roomDay.next")}
              onClick={() => go(addDays(day.date, 1))}
            >
              <ChevronRightIcon aria-hidden />
            </Button>
            <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-semibold text-base">
              {dayHeading(day.date, day.timeZone)}
              <span className="font-normal text-muted-foreground text-sm">
                {t("gym.roomDay.count", { count })}
              </span>
            </h2>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {day.date === day.today ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  className="max-md:h-11"
                  onClick={() => go(day.today)}
                >
                  {t("gym.roomDay.today")}
                </Button>
              )}
              <Input
                type="date"
                aria-label={t("gym.roomDay.day")}
                className="w-40 max-md:h-11"
                value={day.date}
                onChange={(e) => e.target.value && go(e.target.value)}
              />
              {day.rooms.length > 1 ? (
                <Select
                  value={one?.id ?? EVERY}
                  onValueChange={(next) => {
                    setRoomId(next);
                    setPanel(null);
                  }}
                >
                  <SelectTrigger aria-label={t("gym.room.room")} className="max-md:min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EVERY}>{t("gym.roomDay.all")}</SelectItem>
                    {day.rooms.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {whereLabel({ room: r.name, location: r.location })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
            </div>
          </div>
          {said ? (
            <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
              {said}
            </p>
          ) : null}
          <HourCalendar<Placed>
            key={`${day.date} ${roomId}`}
            days={columns}
            all={all}
            opensAt={all.map((x) => x.starts).sort()[0] ?? "06:00"}
            snug={Boolean(panel)}
            addWords={(room, time) => t("gym.roomDay.addAt", { room, time })}
            onAdd={(id, time) => open({ kind: "book", roomId: id, time })}
            block={(x, id, { height, narrow }) => (
              <OnGrid
                item={x.item}
                day={day}
                height={height}
                narrow={narrow}
                current={panel?.kind === "item" && panel.item.id === x.item.id}
                onOpen={() => open({ kind: "item", roomId: id, item: x.item })}
              />
            )}
            className="h-[calc(100dvh-14rem)] min-h-[26rem]"
          />
        </div>
        {panel?.kind === "book" && inPanel ? (
          <BookIn
            key={`${panel.roomId} ${panel.time} ${day.date}`}
            bookings={bookings}
            rooms={day.rooms}
            room={inPanel}
            date={day.date}
            time={panel.time}
            zone={day.timeZone}
            currency={day.currency}
            onDone={done}
            onClose={() => setPanel(null)}
          />
        ) : null}
        {panel?.kind === "block" && inPanel ? (
          <BlockTime
            key={`${panel.roomId} ${day.date}`}
            bookings={bookings}
            rooms={day.rooms}
            room={inPanel}
            date={day.date}
            zone={day.timeZone}
            onDone={done}
            onClose={() => setPanel(null)}
          />
        ) : null}
        {panel?.kind === "item" && inPanel ? (
          <OneOnDay
            key={panel.item.id ?? panel.item.startsAt}
            bookings={bookings}
            room={inPanel}
            item={inPanel.items.find((i) => i.id === panel.item.id) ?? panel.item}
            zone={day.timeZone}
            currency={day.currency}
            {...(links ? { links } : {})}
            onChanged={(words) => {
              setSaid(words);
              void read.refetch?.();
            }}
            onDone={done}
            onClose={() => setPanel(null)}
          />
        ) : null}
      </SideDock>
    </section>
  );
}

/** One thing in a room on the hour scale: a booking, a class, or a time kept for something else. */
function OnGrid({
  item,
  day,
  height,
  narrow,
  current,
  onOpen,
}: {
  item: RoomDayItem;
  day: RoomDayView;
  height: number;
  narrow: boolean;
  current: boolean;
  onOpen: () => void;
}) {
  const time = formatClockRange(item.startsAt, item.endsAt, day.timeZone);
  const beside = ` · ${time}`;
  const line = dayItemLine(item, day.currency);
  // A booking or a time kept is pressed; a class is changed on the timetable.
  const opens = item.kind === "booking" || item.kind === "block";
  return (
    <Pressable
      {...(current ? { "data-current": "" } : {})}
      className={cn(
        "flex size-full flex-col overflow-hidden rounded-sm border border-l-2 px-1.5 text-left text-xs",
        height >= 40 && "py-1",
        item.kind === "booking" && "border-l-primary bg-card",
        item.kind === "block" && "border-dashed bg-muted",
        (item.kind === "class" || item.kind === "other") && "border-l-foreground bg-muted",
        opens && "cursor-pointer hover:bg-accent",
        current && "ring-2 ring-foreground",
      )}
      press={
        opens
          ? {
              onClick: onOpen,
              "aria-label": [nameOf(item), time, line].filter(Boolean).join(", "),
            }
          : undefined
      }
    >
      <span className={cn("font-medium", height < 56 ? "truncate" : "line-clamp-2")}>
        {nameOf(item)}
        {height < 40 && !narrow ? (
          <span className="font-normal text-muted-foreground">{beside}</span>
        ) : null}
      </span>
      {height >= 40 ? (
        <span className="truncate text-muted-foreground">
          {height < 56 && line ? `${time} · ${line}` : time}
        </span>
      ) : null}
      {height >= 56 && line ? <span className="truncate text-muted-foreground">{line}</span> : null}
    </Pressable>
  );
}
