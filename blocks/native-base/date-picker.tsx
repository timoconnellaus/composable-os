// A date and time picker for the app: a field that reads as words ("14 March", "Not set") and opens
// a sheet of wheels, with Remove and Save (COS-60). Nothing is typed, so no day can be impossible.
// Plain JavaScript on `Sheet` (a scroll view snapping to rows), no native module. One part, four
// modes:
//
// - `day-month`: a day and a month, no year (a birthday): `{ day, month }`;
// - `date`: a calendar date, `YYYY-MM-DD`;
// - `time`: hours and minutes, the minutes on a step (5 unless told otherwise);
// - `datetime`: both.
//
// A time is the business's: `time` and `datetime` take its zone, show the moment in it and return
// the moment (ISO) its clock names, never read in the phone's zone. The words come from the
// display helpers. The wheels' arithmetic is the exported `picker*` functions, tested without a
// screen; each wheel is adjustable by a screen reader (increment, decrement).
import {
  clockIn,
  dateIn,
  formatClock,
  formatDay,
  formatDayTime,
  momentAt,
  monthName,
} from "@composable-os/client";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "./button.tsx";
import { type Need, OPTIONAL } from "./field.tsx";
import { Sheet } from "./sheet.tsx";
import { theme } from "./theme.ts";

export type PickerMode = "day-month" | "date" | "time" | "datetime";
/** A day and a month, no year (`day-month`). */
export type DayMonth = { day: number; month: number };
/** What a mode holds: `{ day, month }`, else a calendar date or a moment as a string. */
export type PickerValue = DayMonth | string;
export type WheelKey = "day" | "month" | "year" | "hour" | "minute";
/** Where the wheels stand. `day-month` keeps a leap year, so February has its 29th. */
export type PickerParts = Record<WheelKey, number>;
export type Wheel = {
  key: WheelKey;
  /** Its name, said by a screen reader: "Day", "Month". */
  label: string;
  options: { value: number; label: string }[];
  selected: number;
};
export type WheelOptions = {
  /** Minutes between a time's choices; 5 by default. */
  minuteStep?: number;
  /** The years a date offers; a hundred back to ten ahead of this year by default. */
  years?: { from: number; to: number };
  /** Where a date's wheels start with none held, YYYY-MM-DD; today by default. */
  startAt?: string;
};

const NOT_SET = "Not set";
const LEAP_YEAR = 2000;
const pad2 = (n: number) => String(n).padStart(2, "0");
const isTime = (mode: PickerMode) => mode === "time" || mode === "datetime";
const hasDate = (mode: PickerMode) => mode !== "time";

function daysIn(mode: PickerMode, year: number, month: number): number {
  return new Date(Date.UTC(mode === "day-month" ? LEAP_YEAR : year, month, 0)).getUTCDate();
}

function splitDate(date: string): Pick<PickerParts, "year" | "month" | "day"> {
  const [year, month, day] = date.split("-").map(Number);
  return { year: year ?? LEAP_YEAR, month: month ?? 1, day: day ?? 1 };
}

function partsDate(parts: PickerParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/** The words a value shows: "14 March", "28 Feb 2027", "9:00 am"; "Not set" for none. */
export function pickerWords(
  mode: PickerMode,
  value: PickerValue | null | undefined,
  zone?: string,
): string {
  if (value === null || value === undefined || value === "") return NOT_SET;
  if (typeof value !== "string") return `${value.day} ${monthName(value.month)}`;
  if (mode === "date") return formatDay(value) || NOT_SET;
  if (mode === "time") return formatClock(value, zone) || NOT_SET;
  return formatDayTime(value, { zone }) || NOT_SET;
}

/**
 * Where the wheels start: at the value, or at now (today; a time on the minute step) when there
 * is none. A moment is read in `zone`; a day and a date with no value are today on the phone.
 */
export function pickerStart(
  mode: PickerMode,
  value: PickerValue | null | undefined,
  options: { zone?: string; now?: Date; minuteStep?: number } = {},
): PickerParts {
  const now = options.now ?? new Date();
  if (!isTime(mode)) {
    if (value && typeof value !== "string") {
      return { year: LEAP_YEAR, month: value.month, day: value.day, hour: 0, minute: 0 };
    }
    const date = splitDate(typeof value === "string" && value ? value : dateIn(now, options.zone));
    return { ...date, year: mode === "day-month" ? LEAP_YEAR : date.year, hour: 0, minute: 0 };
  }
  const given = typeof value === "string" && value ? clockIn(value, options.zone) : null;
  const clock = given ?? clockIn(now, options.zone) ?? { date: "", hour: 0, minute: 0 };
  const step = options.minuteStep ?? 5;
  const minute = given ? clock.minute : clock.minute - (clock.minute % step);
  return { ...splitDate(clock.date), hour: clock.hour, minute };
}

/** The wheels a mode shows, in order, each with the choices it offers and the one chosen. */
export function pickerWheels(
  mode: PickerMode,
  parts: PickerParts,
  options: WheelOptions = {},
): Wheel[] {
  const wheels: Wheel[] = [];
  const range = (from: number, to: number, label: (n: number) => string, step = 1) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step).map(
      (value) => ({ value, label: label(value) }),
    );
  if (hasDate(mode)) {
    const days = daysIn(mode, parts.year, parts.month);
    wheels.push(
      { key: "day", label: "Day", options: range(1, days, String), selected: parts.day },
      {
        key: "month",
        label: "Month",
        options: range(1, 12, (m) => monthName(m)),
        selected: parts.month,
      },
    );
  }
  if (mode === "date" || mode === "datetime") {
    const year = new Date().getUTCFullYear();
    const from = Math.min(options.years?.from ?? year - 100, parts.year);
    const to = Math.max(options.years?.to ?? year + 10, parts.year);
    wheels.push({
      key: "year",
      label: "Year",
      options: range(from, to, String),
      selected: parts.year,
    });
  }
  if (isTime(mode)) {
    const step = Math.max(1, Math.min(60, options.minuteStep ?? 5));
    const minutes = range(0, 59, pad2, step);
    // A saved minute off the step stays a choice, so opening the sheet changes nothing.
    if (!minutes.some((m) => m.value === parts.minute)) {
      minutes.push({ value: parts.minute, label: pad2(parts.minute) });
      minutes.sort((a, b) => a.value - b.value);
    }
    wheels.push(
      {
        key: "hour",
        label: "Hour",
        options: range(0, 23, (h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`),
        selected: parts.hour,
      },
      { key: "minute", label: "Minute", options: minutes, selected: parts.minute },
    );
  }
  return wheels;
}

/** One wheel turned to `value`; a day the new month or year does not have moves to its last. */
export function pickerChange(
  mode: PickerMode,
  parts: PickerParts,
  key: WheelKey,
  value: number,
): PickerParts {
  const next = { ...parts, [key]: value };
  return { ...next, day: Math.min(next.day, daysIn(mode, next.year, next.month)) };
}

/** What the wheels say, as the mode holds it: a time is the moment `zone`'s clock reads. */
export function pickerValue(mode: "day-month", parts: PickerParts, zone?: string): DayMonth;
export function pickerValue(
  mode: "date" | "time" | "datetime",
  parts: PickerParts,
  zone?: string,
): string;
export function pickerValue(mode: PickerMode, parts: PickerParts, zone?: string): PickerValue;
export function pickerValue(mode: PickerMode, parts: PickerParts, zone?: string): PickerValue {
  if (mode === "day-month") return { day: parts.day, month: parts.month };
  if (mode === "date") return partsDate(parts);
  return momentAt(partsDate(parts), parts.hour, parts.minute, zone ?? "UTC");
}

// --- The part ------------------------------------------------------------------------------------

type FieldCommon = {
  /** The field's name, said with its value ("Birthday, 14 March") and the sheet's title. */
  label: string;
  /** Words above the field, after its name and need: "day and month only". */
  caption?: string;
  /**
   * Whether it may be left unset (screen standard E2): an optional one is named above the field
   * with the shared mark, "Birthday (optional): day and month only".
   */
  need?: Need;
  /** The sheet's title, when not the label. */
  title?: string;
  /** Offered as Remove while there is a value. */
  onRemove?: () => unknown;
  busy?: boolean;
  testID?: string;
  /** Drawn with its sheet open (a preview's picture of the wheels). */
  startOpen?: boolean;
} & WheelOptions;

export type DatePickerFieldProps = FieldCommon &
  (
    | { mode: "day-month"; value: DayMonth | null; onSave: (value: DayMonth) => unknown }
    | { mode: "date"; value: string | null; onSave: (value: string) => unknown }
    | {
        mode: "time" | "datetime";
        /** A moment (ISO). */
        value: string | null;
        /** The business's IANA zone: the moment is shown and picked in it. */
        zone: string;
        onSave: (value: string) => unknown;
      }
  );

/** The closed field, reading as its value in words, and the sheet of wheels it opens. */
export function DatePickerField(props: DatePickerFieldProps) {
  const { mode, label, caption, title, busy, testID } = props;
  const zone = props.mode === "time" || props.mode === "datetime" ? props.zone : undefined;
  const start = () =>
    pickerStart(mode, props.value ?? props.startAt, { zone, minuteStep: props.minuteStep });
  const [parts, setParts] = useState<PickerParts | null>(() => (props.startOpen ? start() : null));
  const words = pickerWords(mode, props.value, zone);
  const wheels = parts ? pickerWheels(mode, parts, props) : [];

  function save() {
    if (!parts) return;
    setParts(null);
    if (props.mode === "day-month") props.onSave(pickerValue("day-month", parts));
    else props.onSave(pickerValue(props.mode, parts, zone));
  }
  function remove() {
    setParts(null);
    props.onRemove?.();
  }

  return (
    <View style={styles.part}>
      {props.need === "optional" ? (
        <Text style={styles.caption}>
          {`${label} ${OPTIONAL}`}
          {caption ? `: ${caption}` : ""}
        </Text>
      ) : caption ? (
        <Text style={styles.caption}>{caption}</Text>
      ) : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${words}`}
        style={styles.field}
        onPress={() => setParts(start())}
      >
        <Text style={props.value ? styles.value : styles.unset}>{words}</Text>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
      <Sheet open={parts !== null} title={title ?? label} onClose={() => setParts(null)}>
        <View style={styles.wheels}>
          {wheels.map((wheel) => (
            <WheelColumn
              key={wheel.key}
              wheel={wheel}
              onChange={(value) =>
                setParts((p) => (p ? pickerChange(mode, p, wheel.key, value) : p))
              }
            />
          ))}
        </View>
        <View style={styles.buttons}>
          {props.value && props.onRemove ? (
            <View style={styles.button}>
              <Button quiet label="Remove" onPress={remove} />
            </View>
          ) : null}
          <View style={styles.button}>
            <Button label="Save" busy={busy} onPress={save} />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

const ROW = 40;
const SHOWN = 5;

/** One wheel: rows snapping to the band in the middle; a row pressed is chosen. */
function WheelColumn({ wheel, onChange }: { wheel: Wheel; onChange: (value: number) => void }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(
    0,
    wheel.options.findIndex((o) => o.value === wheel.selected),
  );
  const chosen = wheel.options[index];
  useEffect(() => {
    scroll.current?.scrollTo?.({ y: index * ROW, animated: true });
  }, [index]);

  const choose = (at: number) => {
    const option = wheel.options[Math.max(0, Math.min(wheel.options.length - 1, at))];
    if (option && option.value !== wheel.selected) onChange(option.value);
  };
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    choose(Math.round(event.nativeEvent.contentOffset.y / ROW));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={wheel.label}
      accessibilityValue={{ text: chosen?.label ?? "" }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) =>
        choose(index + (event.nativeEvent.actionName === "increment" ? 1 : -1))
      }
      style={styles.wheel}
    >
      <View pointerEvents="none" style={styles.band} />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        // Inside a sheet that scrolls, the wheel still takes its own drag (Android).
        nestedScrollEnabled
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * ROW }}
        contentContainerStyle={styles.rows}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(event) => {
          // A drag let go without a flick settles here; a flick settles when it stops.
          if (Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.05) settle(event);
        }}
      >
        {wheel.options.map((option, i) => (
          <Pressable
            key={option.value}
            importantForAccessibility="no"
            style={styles.row}
            onPress={() => choose(i)}
          >
            <Text style={i === index ? styles.on : styles.off}>{option.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: theme.space.xs + 4 },
  caption: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  field: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm + 6,
  },
  value: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
  unset: { fontSize: theme.font.body, color: theme.color.muted, fontFamily: theme.font.family },
  chevron: { fontSize: theme.font.body, color: theme.color.muted, fontFamily: theme.font.family },
  wheels: { flexDirection: "row", gap: theme.space.sm, height: ROW * SHOWN },
  wheel: { flex: 1, height: ROW * SHOWN },
  band: {
    position: "absolute",
    left: 0,
    right: 0,
    top: ROW * Math.floor(SHOWN / 2),
    height: ROW,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  rows: { paddingVertical: ROW * Math.floor(SHOWN / 2) },
  row: { height: ROW, alignItems: "center", justifyContent: "center" },
  on: {
    fontSize: theme.font.body + 2,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  off: { fontSize: theme.font.body + 2, color: theme.color.muted, fontFamily: theme.font.family },
  buttons: { flexDirection: "row", gap: theme.space.sm + 4 },
  button: { flex: 1 },
});
