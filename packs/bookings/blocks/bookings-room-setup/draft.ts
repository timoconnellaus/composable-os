// What the Rooms set-up screen holds while a room is being changed: every number as typed, so a
// half-written one is never lost, and turned into what the host saves when it is.
import type { HoursStretch } from "@composable-os/client";
import {
  type Needs,
  needsIn,
  type RoomSave,
  type RoomSetupRoom,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { PickedAges } from "../ui-ages-pick/ages-pick.tsx";

/** What a length costs, as typed: with a membership, with none, each person after the first. */
export interface DraftPrices {
  price: string;
  other: string;
  extra: string;
}

export interface DraftLength extends DraftPrices {
  /** Null until it is saved. */
  id: string | null;
  minutes: number;
}

/** Another price for starts on some days between two times. */
export interface DraftTime {
  key: string;
  weekdays: string[];
  from: string;
  until: string;
  /** For each length, by its minutes. */
  prices: Record<number, { price: string; other: string }>;
}

export interface DraftHours {
  key: string;
  days: string[];
  from: string;
  to: string;
}

type Settings = Pick<
  RoomSetupRoom,
  | "bookable"
  | "byPlace"
  | "most"
  | "hours"
  | "step"
  | "keepFree"
  | "aheadDays"
  | "mostDay"
  | "mostWeek"
  | "backToBack"
  | "changeMinutes"
  | "payThere"
  | "adultUnder"
  | "adultMost"
  | "adultPlace"
>;

export interface Draft extends Settings {
  roomId: string | null;
  /** Where it is; null while the business has one location. */
  location: string | null;
  name: string;
  about: string;
  photo: string | null;
  ages: PickedAges;
  /** The business's own words to tick before it is booked. */
  tick: string;
  /** A level or a skill somebody has first; null: nothing. */
  needs: Needs | null;
  lengths: DraftLength[];
  times: DraftTime[];
  own: DraftHours[];
  /** The plans it is free with, and how many room bookings a week each gives; null: any number. */
  plans: { id: string; uses: number | null }[];
}

const typed = (value: number | null) => (value === null ? "" : String(value));
const WEEK = ["mon", "tue", "wed", "thu", "fri"];

export const blankHours = (): DraftHours[] => [
  { key: crypto.randomUUID(), days: WEEK, from: "06:00", to: "21:00" },
  { key: crypto.randomUUID(), days: ["sat", "sun"], from: "07:00", to: "18:00" },
];

export const blankTime = (): DraftTime => ({
  key: crypto.randomUUID(),
  weekdays: WEEK,
  from: "00:00",
  until: "14:00",
  prices: {},
});

export const newLength = (minutes: number): DraftLength => ({
  id: null,
  minutes,
  price: "",
  other: "",
  extra: "",
});

/** A new one: nobody books it until someone turns that on. */
export const blankDraft = (location: string | null = null): Draft => ({
  roomId: null,
  location,
  name: "",
  about: "",
  photo: null,
  bookable: false,
  byPlace: false,
  most: 2,
  hours: "business",
  step: 30,
  keepFree: 0,
  aheadDays: 14,
  mostDay: 1,
  mostWeek: null,
  backToBack: false,
  changeMinutes: 240,
  payThere: true,
  ages: null,
  adultUnder: null,
  adultMost: null,
  adultPlace: null,
  tick: "",
  needs: null,
  lengths: [newLength(30), newLength(60)],
  times: [],
  own: blankHours(),
  plans: [],
});

export const draftOf = (
  room: RoomSetupRoom,
  own: readonly HoursStretch[] | null,
  plans: Draft["plans"],
): Draft => ({
  roomId: room.id,
  location: room.location,
  name: room.name,
  about: room.about ?? "",
  photo: room.photo?.media ?? null,
  bookable: room.bookable,
  byPlace: room.byPlace,
  most: room.most,
  hours: room.hours,
  step: room.step,
  keepFree: room.keepFree,
  aheadDays: room.aheadDays,
  mostDay: room.mostDay,
  mostWeek: room.mostWeek,
  backToBack: room.backToBack,
  changeMinutes: room.changeMinutes,
  payThere: room.payThere,
  ages:
    room.agesFrom === null && room.agesTo === null
      ? null
      : { from: room.agesFrom, to: room.agesTo, in: room.agesIn },
  adultUnder: room.adultUnder,
  adultMost: room.adultMost,
  adultPlace: room.adultPlace,
  tick: room.bookingTick ?? "",
  needs: needsIn(room.needs),
  lengths: room.lengths.map((l) => ({
    id: l.id,
    minutes: l.minutes,
    price: typed(l.price ?? null),
    other: typed(l.otherPrice ?? null),
    extra: typed(l.extraPrice ?? null),
  })),
  times: room.times.map((x) => ({
    key: crypto.randomUUID(),
    weekdays: [...x.weekdays],
    from: x.from,
    until: x.until === "24:00" ? "00:00" : x.until,
    prices: Object.fromEntries(
      x.prices.map((p) => [p.minutes, { price: typed(p.price), other: typed(p.otherPrice) }]),
    ),
  })),
  own: own?.length
    ? own.map((h) => ({ key: crypto.randomUUID(), days: [...h.days], from: h.from, to: h.to }))
    : blankHours(),
  plans,
});

/** A typed amount: null when empty, undefined when it is not one. */
export function amountOf(value: string): number | null | undefined {
  const text = value.trim().replace(/^\$/, "").replaceAll(",", "");
  if (!text) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

/** Lengths there is a button for; another is typed. */
export const USUAL_LENGTHS = [15, 30, 45, 60, 90, 120];

/** A typed length in minutes the host takes, or null. */
export function minutesOf(value: string): number | null {
  const minutes = Number(value.trim());
  const whole = value.trim() !== "" && Number.isInteger(minutes) && minutes % 5 === 0;
  return whole && minutes >= 5 && minutes <= 1_440 ? minutes : null;
}

export interface Problems {
  lengths?: string;
  prices?: string;
  times?: string;
  hours?: string;
}

const pricesOf = (draft: Draft, time: DraftTime) =>
  draft.lengths.map((l) => ({
    minutes: l.minutes,
    price: amountOf(time.prices[l.minutes]?.price ?? ""),
    other: amountOf(time.prices[l.minutes]?.other ?? ""),
  }));

/** What has to be put right before it is saved, each beside what it is about. */
export function problemsOf(draft: Draft): Problems {
  const out: Problems = {};
  if (draft.hours === "own" && draft.own.some((h) => !h.days.length || !h.from || !h.to)) {
    out.hours = t("gym.roomSetUp.badHours");
  }
  if (!draft.bookable) return out;
  if (!draft.lengths.length) out.lengths = t("gym.roomSetUp.lengthsMissing");
  if (draft.lengths.some((l) => [l.price, l.other, l.extra].some((p) => amountOf(p) === undefined)))
    out.prices = t("gym.roomSetUp.badPrice");
  for (const time of draft.times) {
    const prices = pricesOf(draft, time);
    if (prices.some((p) => p.price === undefined || p.other === undefined))
      out.times = t("gym.roomSetUp.badPrice");
    else if (!time.from || !time.until || prices.every((p) => p.price === null && p.other === null))
      out.times = t("gym.roomSetUp.badTimes");
  }
  return out;
}

/** What the host is asked to save. Only for a draft `problemsOf` finds nothing in. */
export const saveOf = (draft: Draft): RoomSave => ({
  ...(draft.roomId ? { roomId: draft.roomId } : {}),
  location: draft.location,
  name: draft.name.trim(),
  about: draft.about.trim() || null,
  bookable: draft.bookable,
  byPlace: draft.byPlace,
  most: draft.most,
  hours: draft.hours,
  step: draft.step,
  keepFree: draft.keepFree,
  aheadDays: draft.aheadDays,
  mostDay: draft.mostDay,
  mostWeek: draft.mostWeek,
  backToBack: draft.backToBack,
  changeMinutes: draft.changeMinutes,
  payThere: draft.payThere,
  agesFrom: draft.ages?.from ?? null,
  agesTo: draft.ages?.to ?? null,
  agesIn: draft.ages?.in ?? "years",
  adultUnder: draft.adultUnder,
  adultMost: draft.adultMost,
  adultPlace: draft.adultPlace,
  bookingTick: draft.tick.trim() || null,
  needs: draft.needs,
  lengths: draft.lengths.map((l) => ({
    id: l.id,
    minutes: l.minutes,
    price: amountOf(l.price) ?? null,
    otherPrice: amountOf(l.other) ?? null,
    extraPrice: amountOf(l.extra) ?? null,
  })),
  times: draft.times.flatMap((time) => {
    const prices = pricesOf(draft, time).flatMap((p) =>
      p.price === null && p.other === null
        ? []
        : [{ minutes: p.minutes, price: p.price ?? null, otherPrice: p.other ?? null }],
    );
    if (!prices.length) return [];
    return [
      {
        weekdays: time.weekdays as NonNullable<RoomSave["times"]>[number]["weekdays"],
        from: time.from,
        // Midnight at the end of the day.
        until: time.until === "00:00" ? "24:00" : time.until,
        prices,
      },
    ];
  }),
});

/** The room's own week, as the host keeps it. */
export const ownHoursOf = (draft: Draft) =>
  draft.own.map(({ days, from, to }) => ({ days, from, to }));
