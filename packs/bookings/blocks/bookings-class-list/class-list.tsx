// A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked
// and who waits (and who was asked about a place, and what they said), drawn by the generated ClassListView. On the class's own day it is the check-in:
// a box to tick each name, which the host answers (who ticked first when two coaches tick at once,
// whether the list is open yet). Nothing here shows what anyone paid with. "Health note" marks a
// yes on someone's current health form (stage 44, decision 18), with the line written for coaches
// under the name (stage 177): the host gives those two and never an answer.
// Not designed yet (stage 96 step 7's Status): choosing one of today's classes when the list is
// opened from the navigation, the host's answer after a tick, and the phone's
// cancel-class question (the button waits for it).
import type { ScreenLinks } from "@composable-os/client";
import { dateIn, formatClock } from "@composable-os/client";
import type { BookingsHooks, MarkResult } from "@composable-os/pack-bookings/client";
import {
  classTime,
  missingLabel,
  ordinal,
  todayIn,
  viewerTimeZone,
  waiterLine,
  withAdultLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { ClassMisses, type ClassMissHooks } from "../bookings-misses/class-misses.tsx";
import { type Asked, useClassCare } from "../bookings-one-to-one-parts/class-care.tsx";
import { ClassGear } from "../bookings-one-to-one-parts/class-gear.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { ClassListView, type ClassListViewProps } from "./class-list-view.tsx";

type Hooks = Pick<BookingsHooks, "useRoster" | "useMarkAttended" | "useUndoAttended"> &
  ClassMissHooks &
  Partial<Pick<BookingsHooks, "useCareOf">>;
type Roster = NonNullable<ReturnType<BookingsHooks["useRoster"]>["data"]>;

/**
 * A class's list as the admin shows it: on a class's page, that class's list; opened from the
 * navigation (a coach), today's classes in this browser's zone to choose one from. Which classes
 * a coach may open (today's only) is the host's: it lists no others.
 */
export function TodayClassList({
  bookings,
  classId,
  links,
}: {
  bookings: Hooks & Pick<BookingsHooks, "useDay">;
  classId?: string;
  links?: ScreenLinks;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  if (classId) return <ClassList bookings={bookings} classId={classId} links={links} />;
  if (chosen) {
    return (
      <ClassList
        bookings={bookings}
        classId={chosen}
        links={links}
        onBack={() => setChosen(null)}
      />
    );
  }
  return <TodayClasses bookings={bookings} onOpen={setChosen} />;
}

// Not designed yet: today's classes to choose one from, when the list is opened from the menu.
function TodayClasses({
  bookings,
  onOpen,
}: {
  bookings: Pick<BookingsHooks, "useDay">;
  onOpen: (classId: string) => void;
}) {
  const timeZone = viewerTimeZone();
  const day = bookings.useDay({ date: todayIn(timeZone), timeZone });
  if (day.isPending)
    return <PageSkeleton inPage shape="list" label="today's classes" className="p-4" />;
  if (day.error || !day.data) return <FieldError>We could not load today's classes.</FieldError>;
  if (!day.data.classes.length) return <EmptyState role="status" title="No classes today." />;
  return (
    <ul className="grid grid-cols-1 gap-2 p-4" aria-label="Today's classes">
      {day.data.classes.map((klass) => (
        <li key={klass.id} className="min-w-0">
          {/* The name and time wrap inside the row, which grows with them and is never under 44
              high (U10): on one line the row ran 128 px past a phone's right edge. */}
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-11 w-full justify-between gap-3 py-2 text-left whitespace-normal"
            onClick={() => onOpen(klass.id)}
          >
            <span className="min-w-0">
              {klass.title ?? "Class"} · {classTime(klass)}
            </span>
            <span className="shrink-0 whitespace-nowrap">
              {klass.state === "scheduled" ? `${klass.booked} booked` : klass.state}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** The states of a booking on the list a coach ticks; cancelled and moved ones are not on it. */
const ON_LIST = new Set(["booked", "attended", "no_show", "no_show_excused"]);

/** What a row says of a booking beside the name: came, did not come; nothing while booked. */
function stateWords({ state, online }: { state: string | null; online: boolean }): string {
  if (state === "attended") return "Came";
  if (state === "no_show" || state === "no_show_excused") return "Did not come";
  // They are not in the room: nobody waits for them there (stage 154).
  return online ? t("gym.classes.joiningOnline") : "";
}

/** The class, when it is and where, for an accident written down from it. */
const whereOf = (klass: Roster["class"]) =>
  [klass.title ?? "Class", classTime(klass), klass.room].filter(Boolean).join(", ");

/** What a coach is told of someone's health: the mark, and the line written for coaches. */
function healthOf(b: Roster["bookings"][number]) {
  return { healthNote: b.healthNote === true, healthLine: b.healthLine ?? undefined };
}

/** The view's props from the host's list: the check-in on the class's own day, else the list. */
export function classListProps(
  list: Roster,
  on: {
    tick?: (bookingId: string, came: boolean) => void;
    busy?: boolean;
    back?: string;
    bookSomeoneIn?: () => void;
    call?: (who: Asked) => void;
  } = {},
): ClassListViewProps {
  const klass = list.class;
  const zone = klass.timeZone;
  const booked = list.bookings.filter((b) => ON_LIST.has(b.state ?? ""));
  const waiting = list.bookings.filter((b) => b.state === "waiting");
  // "Leo, with Priya": the coach sees which adult is there for a child (stage 167).
  const name = (b: Roster["bookings"][number]) =>
    withAdultLine(b.person?.name ?? "No name", b.adult);
  // Whom to call is for a class's own day (the host refuses a coach any other).
  const today = dateIn(klass.startsAt, zone) === todayIn(zone);
  const careOf = (b: Roster["bookings"][number]) => {
    const { person, care, state } = b;
    const { call } = on;
    return {
      care,
      ...(call && today && person && care && ON_LIST.has(state ?? "")
        ? {
            onCall: () =>
              call({ personId: person.id, name: name(b), care: care.care, where: whereOf(klass) }),
          }
        : {}),
    };
  };
  const checkIn = today && klass.state !== "cancelled";
  return {
    checkIn,
    title: klass.title ?? "Class",
    summary: [classTime(klass), klass.staffMember].filter(Boolean).join(" · "),
    label: t("gym.bookings.booked"),
    count: booked.length,
    queueGroups: [
      {
        id: "booked",
        label: t("gym.bookings.booked"),
        count: booked.length,
        workRows: booked.map((b, i) => ({
          id: b.id,
          title: name(b),
          fact1: stateWords(b),
          divider: i > 0,
          onHold: b.onHold === true,
          missing: missingLabel(list.needs, b),
          ...careOf(b),
          ...healthOf(b),
          line: b.healthLine ?? undefined,
        })),
      },
      ...(waiting.length
        ? [
            {
              id: "waiting",
              label: t("gym.bookings.waitlist"),
              count: waiting.length,
              workRows: waiting.map((b, i) => ({
                id: b.id,
                title: name(b),
                fact1: ordinal(i + 1),
                divider: i > 0,
                onHold: b.onHold === true,
                missing: missingLabel(list.needs, b),
                ...careOf(b),
                ...healthOf(b),
                line: [waiterLine(b, zone), b.healthLine].filter(Boolean).join(" · ") || undefined,
              })),
            },
          ]
        : []),
    ],
    fields: booked.map((b) => ({
      id: b.id,
      name: name(b),
      // When they were ticked, in the class's zone.
      line: b.state === "attended" && b.markedAt ? formatClock(b.markedAt, zone) : stateWords(b),
      checked: b.state === "attended",
      onHold: b.onHold === true,
      missing: missingLabel(list.needs, b),
      ...careOf(b),
      ...healthOf(b),
      checkboxCheckbox: {
        checked: b.state === "attended",
        disabled: on.busy || !on.tick,
        "aria-label": `Came: ${name(b)}`,
        onCheckedChange: (value) => on.tick?.(b.id, value === true),
      },
    })),
    ...(on.bookSomeoneIn ? { bookSomeoneInPress: { onClick: on.bookSomeoneIn } } : {}),
    // Not designed yet on a phone: the cancel-class question (stage 96 step 7's Status).
    cancelClassPress: { disabled: true },
    ...(on.back ? { pageHeaderHref: on.back } : {}),
  };
}

export function ClassList({
  bookings,
  classId,
  links,
  onBack,
}: {
  bookings: Hooks;
  classId: string;
  links?: ScreenLinks;
  onBack?: () => void;
}) {
  const list = bookings.useRoster({ classId });
  const tick = bookings.useMarkAttended();
  const untick = bookings.useUndoAttended();
  const care = useClassCare(bookings, classId, links);
  const [message, setMessage] = useState<string | null>(null);
  if (list.isPending) return <PageSkeleton shape="list" label="the class list" />;
  if (list.error || !list.data) return <FieldError>We could not load the list.</FieldError>;
  const say = async (done: Promise<MarkResult>) => {
    setMessage(null);
    try {
      setMessage((await done).message);
    } catch {
      setMessage("That did not work. Try again.");
    }
    await list.refetch?.();
  };
  const props = classListProps(list.data, {
    tick: (bookingId, came) =>
      void say(came ? tick.mutateAsync({ bookingId }) : untick.mutateAsync({ bookingId })),
    busy: tick.isPending || untick.isPending,
    ...(care.open ? { call: care.open } : {}),
    ...(links ? { back: links.screen("timetable") } : {}),
    ...(links ? { bookSomeoneIn: () => links.go(links.screen("desk")) } : {}),
  });
  return (
    <section aria-label="Class list">
      {/* Not designed yet: back to today's classes when one was chosen from the menu. */}
      {onBack ? (
        <Button type="button" variant="outline" className="m-4 w-fit" onClick={onBack}>
          Today's classes
        </Button>
      ) : null}
      <ClassListView {...props} />
      {care.dialog}
      <div className="px-4 pb-4 empty:hidden">
        <ClassMisses bookings={bookings} classId={classId} />
      </div>
      <div className="px-4 pb-4 empty:hidden">
        <ClassGear list={list.data} />
      </div>
      {/* Not designed yet: the host's answer after a tick. */}
      {message ? (
        <p role="status" className="px-4">
          {message}
        </p>
      ) : null}
    </section>
  );
}
