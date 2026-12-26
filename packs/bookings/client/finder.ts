// The state behind finding a class (stage 154): the day picked, what the list is filtered by, and
// what the host answers for them. The web's and the phone's timetable run it, each with its own
// React and somewhere of its own to keep the filter.
import { todayIn } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { BookingsHooks, MyBooking } from "./index.ts";
import { nextOpening, viewerTimeZone } from "./index.ts";
import {
  ANY_CLASS,
  type ClassFilter,
  chosenChips,
  dayName,
  filterGroups,
  isFiltered,
  noneOn,
  readFilter,
  showLabel,
  stillThere,
  timetableDays,
  timetableInputs,
} from "./timetable.ts";

/** Somewhere on the device to keep a few words (localStorage, AsyncStorage, or shaped like them). */
export interface DeviceStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

/** The parts of React it runs on. */
interface ReactState {
  useState<T>(initial: T): [T, (next: T) => void];
  useEffect(effect: () => void, deps: readonly unknown[]): void;
  useRef<T>(initial: T): { current: T };
}

/** Where the filter is kept on the device. */
const FILTER_KEY = "bookings.classFilter";

/** What the classes are filtered by, kept on the device from one visit to the next. */
function useFilter(
  { useState, useEffect, useRef }: ReactState,
  storage: DeviceStorage | undefined,
) {
  const [filter, setFilter] = useState<ClassFilter>(ANY_CLASS);
  // One chosen before the device's answer is in is never undone by it.
  const chose = useRef(false);
  useEffect(() => {
    if (!storage) return;
    void Promise.resolve()
      .then(() => storage.getItem(FILTER_KEY))
      .then((kept) => {
        if (!chose.current) setFilter(readFilter(kept));
      })
      .catch(() => undefined);
  }, [storage]);
  const choose = (next: ClassFilter) => {
    chose.current = true;
    setFilter(next);
    void Promise.resolve()
      .then(() => storage?.setItem(FILTER_KEY, JSON.stringify(next)))
      .catch(() => undefined);
  };
  return [filter, choose] as const;
}

/** The state of a timetable a class is found in, on the app's own React. */
export function useClassFinder(
  react: ReactState,
  bookings: Pick<BookingsHooks, "useTimetable">,
  /** Without it the filter lasts until the app or the page is closed. */
  storage?: DeviceStorage,
  /** The child booked for: their own plan says when a class opens to them. */
  forPersonId?: string,
  /** Only this location's classes (stage 168); null: every class. */
  location: string | null = null,
) {
  const { useState, useEffect } = react;
  // The business's own zone, learned from its classes; the device's until then.
  const [zone, setZone] = useState<string | null>(null);
  const today = todayIn(zone ?? viewerTimeZone());
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const day = pickedDay && pickedDay > today ? pickedDay : today;
  const [filter, setFilter] = useFilter(react, storage);
  // What is chosen in the filter's sheet, before "Show 2 classes": null while it is closed.
  const [draft, setDraft] = useState<ClassFilter | null>(null);
  const inputs = timetableInputs(today, day, filter);
  const there = location ? { location } : {};
  const about = bookings.useTimetable({ ...inputs.about, ...there });
  const counted = bookings.useTimetable({
    ...timetableInputs(today, today, draft ?? filter).about,
    ...there,
  });
  const timetable = bookings.useTimetable({
    ...inputs.list,
    ...there,
    ...(forPersonId ? { forPersonId } : {}),
  });
  // Drawn again as the next class opens: its Book button is there on the minute.
  const [, redraw] = useState(0);
  const opensIn = nextOpening(timetable.data?.classes);
  useEffect(() => {
    if (opensIn === null) return undefined;
    const timer = setTimeout(() => redraw(Date.now()), opensIn + 250);
    return () => clearTimeout(timer);
  }, [opensIn]);
  // What there is to filter by does not change with the filter: the last answer stands meanwhile.
  const [choices, setChoices] = useState(about.data?.choices);
  const learned = about.data ?? timetable.data;
  const learnedZone = learned?.classes[0]?.timeZone;
  useEffect(() => {
    if (learned) setChoices(learned.choices);
    if (learnedZone) setZone(learnedZone);
  }, [learned, learnedZone]);
  // A choice no longer on the timetable (a coach who left) is dropped, never left to hide it all.
  const known = about.data?.choices;
  useEffect(() => {
    const kept = stillThere(filter, known);
    if (kept !== filter) setFilter(kept);
  }, [filter, known]);

  const filtered = isFiltered(filter);
  const lastDay = timetable.data?.dates.at(-1)?.date;
  /** Nothing to show: the next day there is something, else every class again. */
  const empty = () => {
    const dates = about.data?.dates.filter((one) => one.date !== day);
    const later = dates?.find((one) => one.date > day) ?? dates?.[0];
    const see = later && {
      label: t("gym.classes.seeDay", { day: dayName(later.date, zone) }),
      onPress: () => setPickedDay(later.date),
    };
    return filtered
      ? {
          title: t("gym.classes.noneMatch"),
          action: see ?? {
            label: t("gym.classes.seeNone"),
            onPress: () => setFilter(ANY_CLASS),
          },
        }
      : { title: noneOn(day, zone), action: see ?? null };
  };
  return {
    timetable,
    zone,
    day,
    pickDay: setPickedDay,
    /** The strip's days, with a dot on those these bookings are on. */
    days: (mine: readonly MyBooking[] | undefined) =>
      timetableDays(today, zone, mine, about.data?.dates),
    filtered,
    /** What is chosen, each with the press that takes it away. */
    chosen: chosenChips(filter, choices).map(({ key, label, next }) => ({
      key,
      label,
      onPress: () => setFilter(next),
    })),
    clear: () => setFilter(ANY_CLASS),
    /** Only this class type, from today: where somebody gets what another class needs. */
    seeOnly: (classTypeId: string) => {
      setFilter({ ...ANY_CLASS, classTypes: [classTypeId] });
      setPickedDay(null);
    },
    openFilter: () => setDraft(filter),
    sheet: {
      open: draft !== null,
      groups: filterGroups(draft ?? filter, choices),
      onChange: setDraft as (next: ClassFilter) => void,
      show: showLabel(counted.data?.total),
      busy: !counted.data && !counted.error,
      onShow: () => {
        if (draft) setFilter(draft);
        setDraft(null);
        // From today, so the list holds as many as the button said.
        setPickedDay(null);
      },
      onClose: () => setDraft(null),
    },
    empty,
    /** The rest of a long list. */
    more:
      lastDay && timetable.data?.next
        ? {
            label: t("gym.classes.seeMore", { day: dayName(lastDay, zone) }),
            onPress: () => setPickedDay(lastDay),
          }
        : null,
    refetch: () => Promise.all([timetable.refetch?.(), about.refetch?.()]),
  };
}
