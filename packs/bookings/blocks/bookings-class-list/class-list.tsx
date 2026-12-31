// A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked
// and who waits (and who was asked about a place, and what they said), drawn by the generated ClassListView. On the class's own day it is the check-in:
// a box to tick each name, which the host answers (who ticked first when two coaches tick at once,
// whether the list is open yet). Nothing here shows what anyone paid with. "Health note" marks a
// yes on someone's current health form (stage 44, decision 18), with the line written for coaches
// under the name (stage 177): the host gives those two and never an answer. On the day itself it
// also works with no signal, says who is here for the first time, adds a walk-in, lets somebody in
// whose place was given away, and sorts who is here into groups (stage 173).
// Not designed yet (stage 96 step 7's Status): choosing one of today's classes when the list is
// opened from the navigation, the host's answer after a tick, and the phone's
// cancel-class question (the button waits for it).
import type { ScreenLinks } from "@composable-os/client";
import { dateIn, formatClock, say } from "@composable-os/client";
import type { BookingsHooks, RollDevice } from "@composable-os/pack-bookings/client";
import {
  classTime,
  missingLabel,
  ordinal,
  todayIn,
  useRoll,
  viewerTimeZone,
  visitsLabel,
  waiterLine,
  withAdultLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useRef, useState } from "react";
import { BookIn, type BookInHooks } from "../bookings-desk/book-in.tsx";
import { ClassMisses, type ClassMissHooks } from "../bookings-misses/class-misses.tsx";
import { type Asked, useClassCare } from "../bookings-one-to-one-parts/class-care.tsx";
import { ClassGear } from "../bookings-one-to-one-parts/class-gear.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { ClassListView, type ClassListViewProps } from "./class-list-view.tsx";
import { SortGroups } from "./sort-groups.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useRoster" | "useMarkAttended" | "useUndoAttended" | "useFaces" | "useLetBackIn" | "useSetGroup"
> &
  BookInHooks &
  ClassMissHooks &
  Partial<Pick<BookingsHooks, "useCareOf">>;
/** What it asks of the Levels pack, where it is installed: each person's level (stage 172). */
export interface LevelHooks {
  useClassLevels(classId: string): {
    data?:
      | {
          sets: {
            groups: { level: { name: string } | null; people: { person: { id: string } }[] }[];
          }[];
        }
      | undefined;
  };
}
type Roster = NonNullable<ReturnType<BookingsHooks["useRoster"]>["data"]>;

/**
 * A class's list as the admin shows it: on a class's page, that class's list; opened from the
 * navigation (a coach), today's classes in this browser's zone to choose one from. Which classes
 * a coach may open (today's only) is the host's: it lists no others.
 */
export function TodayClassList({
  bookings,
  levels,
  classId,
  links,
  basicsOnly,
}: {
  bookings: Hooks & Pick<BookingsHooks, "useDay">;
  levels?: LevelHooks;
  classId?: string;
  links?: ScreenLinks;
  basicsOnly?: boolean;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const given = { bookings, levels, links, basicsOnly };
  if (classId) return <ClassList {...given} classId={classId} />;
  if (chosen) {
    return <ClassList {...given} classId={chosen} onBack={() => setChosen(null)} />;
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
/** The ones whose place was given away because they had not come (stage 173). */
const GIVEN_AWAY = new Set(["given_away", "no_show_given"]);

/** This page's own storage and signal; nothing where the browser has none (a drawing of it). */
const DEVICE: RollDevice = {
  get storage() {
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  },
  online: () => globalThis.navigator?.onLine !== false,
  onBack: (listener) => {
    globalThis.addEventListener?.("online", listener);
    return () => globalThis.removeEventListener?.("online", listener);
  },
};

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
    back?: string;
    bookSomeoneIn?: () => void;
    waiting?: number;
    pending?: (bookingId: string) => boolean;
    face?: (personId: string) => string | null;
    level?: (personId: string) => string | null;
    add?: () => void;
    sort?: () => void;
    letIn?: (booking: Roster["bookings"][number]) => void;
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
  const here = booked.filter((b) => b.state === "attended").length;
  const { turnUp, over, limit, forStaff } = klass.day;
  const notes = [
    on.waiting ? { id: "signal", words: t("gym.roll.noSignal", { count: on.waiting }) } : null,
    over > 0 && limit !== null
      ? { id: "over", words: t("gym.roll.over", { count: over, limit }) }
      : null,
    forStaff > 0 ? { id: "staff", words: t("gym.roll.forStaff", { count: forStaff }) } : null,
  ].filter((note) => note !== null);
  const photoOf = (b: Roster["bookings"][number]) => (b.person ? on.face?.(b.person.id) : null);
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
      line: [
        b.person ? on.level?.(b.person.id) : null,
        b.state === "attended" && b.markedAt
          ? formatClock(b.markedAt, zone)
          : stateWords(b) || t("gym.roll.notHereYet"),
      ]
        .filter(Boolean)
        .join(" · "),
      photo: photoOf(b) ?? null,
      group: b.group,
      ...b.marks,
      visits: visitsLabel(b.marks.visits),
      checked: b.state === "attended",
      onHold: b.onHold === true,
      missing: missingLabel(list.needs, b),
      ...careOf(b),
      ...healthOf(b),
      checkboxCheckbox: {
        checked: b.state === "attended",
        disabled: on.pending?.(b.id) || !on.tick,
        "aria-label": `Came: ${name(b)}`,
        onCheckedChange: (value) => on.tick?.(b.id, value === true),
      },
    })),
    hereCount: turnUp
      ? t("gym.roll.here", { count: here })
      : t("gym.roll.count", { here, all: booked.length }),
    emptyList: turnUp
      ? { title: t("gym.roll.nobodyTurnUp"), line: t("gym.roll.nobodyTurnUpLine") }
      : { title: t("gym.roll.nobody"), line: t("gym.roll.nobodyLine") },
    notes,
    ...(on.add
      ? {
          addPress: {
            label: turnUp ? t("gym.roll.addSomeone") : t("gym.roll.addWalkIn"),
            onClick: on.add,
          },
        }
      : {}),
    ...(on.sort && booked.length ? { groupsPress: { onClick: on.sort } } : {}),
    away: list.bookings
      .filter((b) => GIVEN_AWAY.has(b.state ?? ""))
      .map((b) => ({
        id: b.id,
        name: name(b),
        photo: photoOf(b) ?? null,
        line: b.goneAt
          ? t("gym.roll.notHereBy", { time: formatClock(b.goneAt, zone) })
          : t("gym.roll.away"),
        ...(on.letIn
          ? {
              letInPress: {
                "aria-label": t("gym.roll.letInNamed", { name: name(b) }),
                onClick: () => on.letIn?.(b),
              },
            }
          : {}),
      })),
    ...(on.bookSomeoneIn ? { bookSomeoneInPress: { onClick: on.bookSomeoneIn } } : {}),
    // Not designed yet on a phone: the cancel-class question (stage 96 step 7's Status).
    cancelClassPress: { disabled: true },
    ...(on.back ? { pageHeaderHref: on.back } : {}),
  };
}

export function ClassList({
  bookings,
  levels,
  classId,
  links,
  basicsOnly = false,
  onBack,
  device = DEVICE,
}: {
  bookings: Hooks;
  levels?: LevelHooks | undefined;
  classId: string;
  links?: ScreenLinks | undefined;
  /** The reader sees a person's basics only: a missing date of birth is not theirs to add. */
  basicsOnly?: boolean | undefined;
  onBack?: () => void;
  /** Where ticks are kept with no signal, and how it is known; this page's own when left out. */
  device?: RollDevice;
}) {
  const roll = useRoll({ useState, useEffect, useRef }, bookings, classId, device);
  const letBackIn = bookings.useLetBackIn();
  const ids = [
    ...new Set(
      roll.bookings.flatMap((b) => (b.person && shownOnRoll(b.state) ? [b.person.id] : [])),
    ),
  ];
  const faces = bookings.useFaces(ids);
  const standing = levels?.useClassLevels(classId);
  const care = useClassCare(bookings, classId, links);
  const [adding, setAdding] = useState(false);
  const [sorting, setSorting] = useState(false);
  const { list } = roll;
  if (list.isPending) return <PageSkeleton shape="list" label="the class list" />;
  // With no signal the list as it was last read stays: it is what the ticks are made on.
  if (!list.data) return <FieldError>We could not load the list.</FieldError>;
  const data = { ...list.data, bookings: roll.bookings };
  const photos = new Map(
    (faces.data?.items ?? []).map((one) => [one.person, one.smallUrl ?? one.url]),
  );
  const levelOf = new Map(
    (standing?.data?.sets ?? []).flatMap((set) =>
      set.groups.flatMap(({ level, people }) =>
        level ? people.map((one) => [one.person.id, level.name] as const) : [],
      ),
    ),
  );
  const letIn = async (booking: Roster["bookings"][number]) => {
    roll.setMessage(null);
    try {
      const done = await letBackIn.mutateAsync({ bookingId: booking.id });
      const count = data.class.booked + 1;
      roll.setMessage(
        done.result === "in"
          ? t("gym.roll.isIn", { name: booking.person?.name ?? "No name", count })
          : say(done.message),
      );
    } catch {
      roll.setMessage(t("gym.roll.notDone"));
    }
    await list.refetch?.();
  };
  const props = classListProps(data, {
    tick: (bookingId, came) => {
      const booking = data.bookings.find((b) => b.id === bookingId);
      if (booking) void roll.press(booking, came);
    },
    pending: roll.busy,
    waiting: roll.waiting,
    face: (personId) => photos.get(personId) ?? null,
    level: (personId) => levelOf.get(personId) ?? null,
    letIn: (booking) => void letIn(booking),
    sort: () => setSorting((was) => !was),
    ...(data.walkIns ? { add: () => setAdding(true) } : {}),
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
      <ClassListView
        {...props}
        sorting={
          sorting ? (
            <SortGroups
              bookings={bookings}
              classId={classId}
              people={props.fields}
              onChanged={() => void list.refetch?.()}
              onDone={() => setSorting(false)}
            />
          ) : null
        }
      />
      {adding ? (
        <Dialog open onOpenChange={setAdding}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {data.class.day.turnUp ? t("gym.roll.addSomeone") : t("gym.roll.addWalkIn")}
              </DialogTitle>
              <DialogDescription>
                {[props.title, props.summary].join(", ")}. {t("gym.roll.walkInLine")}
              </DialogDescription>
            </DialogHeader>
            <BookIn
              bookings={bookings}
              classId={classId}
              classAges={data.class.ages}
              walkIn
              basicsOnly={basicsOnly}
              onBooked={(name, ticked) => {
                setAdding(false);
                roll.setMessage(t(ticked ? "gym.roll.addedTicked" : "gym.roll.added", { name }));
                void list.refetch?.();
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
      {care.dialog}
      <div className="px-4 pb-4 empty:hidden">
        <ClassMisses bookings={bookings} classId={classId} />
      </div>
      <div className="px-4 pb-4 empty:hidden">
        <ClassGear list={list.data} />
      </div>
      {/* What happened, near the foot where the thumb is; it stays until the next press. */}
      {roll.message ? (
        <p
          role="status"
          className="sticky bottom-4 mx-4 mb-4 rounded-md bg-foreground px-4 py-3 text-sm text-background"
        >
          {say(roll.message)}
        </p>
      ) : null}
    </section>
  );
}

/** Whose face the list shows: everyone on it, and whoever's place was given away. */
const shownOnRoll = (state: string | null) =>
  ON_LIST.has(state ?? "") || GIVEN_AWAY.has(state ?? "");
