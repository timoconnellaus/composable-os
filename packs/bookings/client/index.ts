// The Bookings pack's headless entry (stage 31a step 3; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-bookings/client` and
// hands it its generated client; the bookings blocks (web and native) render what it returns.
// Web and native share this logic, not their screens.
//
// As every pack's entry: the operations are typed from the pack's own tool schemas, it takes the
// client and the app's `useQuery` and `useMutation` as arguments (no React or TanStack import),
// and it holds no rules. When booking opens, whether a cancel is late, whether a class type is
// booked by the gym, the places left and what a booking spends are the host's: a block shows the
// host's answer (`book`'s and `cancel`'s), never works one out.
import {
  addDays,
  ageWords,
  type ClientHolding,
  dateIn,
  formatClock,
  formatClockRange,
  formatDay,
  formatMinutes,
  formatZone,
  type HoursStretch,
  type LocationOperations,
  namesInWords,
  type PackClient,
  packHooks,
  SIGNING_HOOKS_CALL,
  type SigningOperations,
  sameWallClock,
  signingHooks,
  todayIn,
  type UseMutation,
  type UseQuery,
  viewerTimeZone,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { setAdult, withAdult } from "../adults.ts";
import type { answerPlace, askPlace, placeAsks, takeBackAsk } from "../ask-tools.ts";
import type {
  bringRemove,
  bringSave,
  bringSetup,
  changeGear,
  gearPaid,
  gearSave,
  houseRules,
  houseRulesSave,
  whatToBring,
} from "../bring.ts";
import type { ClassDay } from "../class-day.ts";
import type {
  coaches,
  coachPage,
  coachWords,
  coachWordsCheck,
  myCoachPage,
  myCoachPageSave,
} from "../coach-pages.ts";
import type { bookFree, freeClasses } from "../free-class.ts";
import type {
  makeUpClasses,
  makeUpGive,
  makeUps,
  makeUpsFor,
  makeUpTakeOff,
} from "../make-up-tools.ts";
import { t } from "../messages/en.ts";
import type { letOff, missed, myMisses } from "../misses.ts";
import type { nextClasses } from "../next-class.ts";
import type {
  classCoachAdd,
  classCoachRemove,
  keepClass,
  letBackIn,
  setGroup,
  smallClasses,
  stoppedComing,
  stoppedDone,
} from "../on-the-day-tools.ts";
import type {
  bookOneToOne,
  cancelOneToOne,
  moveOneToOne,
  myOneToOnes,
  oneToOneCheck,
  oneToOnes,
  oneToOneTimes,
} from "../one-to-ones.ts";
import type {
  answerCoachAsk,
  askAboutCoach,
  coachAsks,
  myCoach,
  personCoach,
  personCoachSave,
  takeBackCoachAsk,
} from "../one-to-ones-asks.ts";
import type {
  coachBookNext,
  coachMark,
  coachOneToOne,
  coachOneToOnes,
  coachTimes,
} from "../one-to-ones-coach.ts";
import type { coverBookings, coverNeeded, coverSave } from "../one-to-ones-cover.ts";
import type { coachReviews } from "../one-to-ones-reviews.ts";
import type { oneToOnePaid, oneToOneSave, oneToOneSetup } from "../one-to-ones-setup.ts";
import type {
  coachHoldWeekly,
  coachStopWeekly,
  coachWeeklyTimes,
  myWeeklyTimes,
  stopWeeklyTime,
  weeklyTimeStop,
  weeklyTimesFor,
} from "../one-to-ones-weekly.ts";
import type { payWith } from "../pay-with.ts";
import type {
  bookDates,
  change,
  changeOptions,
  repeatFollow,
  repeatFor,
  repeatSet,
  repeatSetFor,
  repeatSkip,
  repeatStop,
  repeatStopFor,
  repeats,
  repeatsFor,
} from "../repeats.ts";
import type {
  bookRoom,
  cancelRoom,
  moveRoom,
  myRooms,
  roomCheck,
  rooms,
  roomTimes,
} from "../rooms.ts";
import type { roomSave, roomSetup } from "../rooms-setup.ts";
import type {
  roomBlock,
  roomCancelFor,
  roomDay,
  roomFor,
  roomMoveFor,
  roomPaid,
  roomSlots,
  roomUnblock,
} from "../rooms-staff.ts";
import type {
  book,
  bookFor,
  buy,
  cancel,
  cancelClass,
  cancelFor,
  careOf,
  classAdd,
  classGet,
  classList,
  classMove,
  classOnce,
  classTimes,
  closeGym,
  day,
  dayLocations,
  family,
  findPeople,
  going,
  joinLink,
  leaveWaitlist,
  markAll,
  markAttended,
  markNoShow,
  mine,
  move,
  openGym,
  returnUse,
  roster,
  streams,
  timetable,
  undoAttended,
} from "../tools.ts";
import type {
  answerFreePlace,
  moveUpWaitlist,
  offerPlace,
  tellMeIfPlaceOpens,
} from "../waitlist-tools.ts";
import type { BringOf } from "./bring.ts";
import type { ExtensionSettings, SettingChanges, ValueAt, ValuesOf } from "./settings.ts";

export * from "./bring.ts";
export * from "./care.ts";
export * from "./make-ups.ts";
export * from "./needs.ts";
export * from "./roll.ts";
export * from "./settings.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations this entry calls, as the generated client types them. */
export type BookingsOperations = SigningOperations & {
  "x.bookings.timetable": { kind: "query" } & Io<typeof timetable>;
  "x.bookings.classGet": { kind: "query" } & Io<typeof classGet>;
  "x.bookings.mine": { kind: "query" } & Io<typeof mine>;
  // Kept for the API contract; the blocks read the host's own family (ADR 0540, as amended).
  "x.bookings.family": { kind: "query" } & Io<typeof family>;
  "location.shown": LocationOperations["location.shown"];
  "me.family": {
    kind: "query";
    input: Record<string, never>;
    output: {
      self: { personId: string; name: string };
      dependants: { personId: string; name: string }[];
      guardians: { personId: string; name: string }[];
    };
  };
  "x.bookings.book": { kind: "mutation" } & Io<typeof book>;
  "x.bookings.cancel": { kind: "mutation" } & Io<typeof cancel>;
  // Make-up classes (stage 182).
  "x.bookings.makeUps": { kind: "query" } & Io<typeof makeUps>;
  "x.bookings.payWith": { kind: "query" } & Io<typeof payWith>;
  "x.bookings.makeUpClasses": { kind: "query" } & Io<typeof makeUpClasses>;
  "x.bookings.makeUpsFor": { kind: "query" } & Io<typeof makeUpsFor>;
  "x.bookings.makeUpGive": { kind: "mutation" } & Io<typeof makeUpGive>;
  "x.bookings.makeUpTakeOff": { kind: "mutation" } & Io<typeof makeUpTakeOff>;
  // Read again each time it is asked for: the link is given only while it is open (stage 154).
  "x.bookings.going": { kind: "query" } & Io<typeof going>;
  "x.bookings.joinLink": { kind: "query" } & Io<typeof joinLink>;
  "x.bookings.leaveWaitlist": { kind: "mutation" } & Io<typeof leaveWaitlist>;
  // A class whose places are asked for (stage 157): the member asks, staff answer on Today.
  "x.bookings.askPlace": { kind: "mutation" } & Io<typeof askPlace>;
  "x.bookings.takeBackAsk": { kind: "mutation" } & Io<typeof takeBackAsk>;
  "x.bookings.placeAsks": { kind: "query" } & Io<typeof placeAsks>;
  "x.bookings.answerPlace": { kind: "mutation" } & Io<typeof answerPlace>;
  // What a class type or a one to one can need first: the levels and skills, by list.
  "needs.choices": {
    kind: "query";
    input: Record<string, never>;
    output: { lists: NeedsChoices };
  };
  // A place that came free, and a full class's bell (stage 165).
  "x.bookings.answerFreePlace": { kind: "mutation" } & Io<typeof answerFreePlace>;
  "x.bookings.tellMeIfPlaceOpens": { kind: "mutation" } & Io<typeof tellMeIfPlaceOpens>;
  "x.bookings.offerPlace": { kind: "mutation" } & Io<typeof offerPlace>;
  "x.bookings.moveUpWaitlist": { kind: "mutation" } & Io<typeof moveUpWaitlist>;
  "x.bookings.day": { kind: "query" } & Io<typeof day>;
  "x.bookings.dayLocations": { kind: "query" } & Io<typeof dayLocations>;
  "x.bookings.classList": { kind: "query" } & Io<typeof classList>;
  "x.bookings.bookFor": { kind: "mutation" } & Io<typeof bookFor>;
  "x.bookings.cancelFor": { kind: "mutation" } & Io<typeof cancelFor>;
  "x.bookings.returnUse": { kind: "mutation" } & Io<typeof returnUse>;
  // Late cancels and no-shows (stage 164): the desk's list, letting someone off, a member's count.
  "x.bookings.missed": { kind: "query" } & Io<typeof missed>;
  /** Which of the named pack tools the signed-in person may call (ADR 1001). */
  "access.mine": {
    kind: "query";
    input: { operations?: string[] };
    output: { operations: string[] };
  };
  "x.bookings.letOff": { kind: "mutation" } & Io<typeof letOff>;
  "x.bookings.myMisses": { kind: "query" } & Io<typeof myMisses>;
  "x.bookings.findPeople": { kind: "query" } & Io<typeof findPeople>;
  // A drop-in (ADR 0560): the booking held with its order, then the provider's page (web only).
  "x.bookings.buy": { kind: "mutation" } & Io<typeof buy>;
  "x.bookings.freeClasses": { kind: "query" } & Io<typeof freeClasses>;
  "x.bookings.bookFree": { kind: "mutation" } & Io<typeof bookFree>;
  "order.checkout": {
    kind: "mutation";
    input: { id: string; token?: string; returnUrl: string };
    output: { url: string };
  };
  "x.bookings.roster": { kind: "query" } & Io<typeof roster>;
  "x.bookings.careOf": { kind: "query" } & Io<typeof careOf>;
  "x.bookings.markAttended": { kind: "mutation" } & Io<typeof markAttended>;
  "x.bookings.undoAttended": { kind: "mutation" } & Io<typeof undoAttended>;
  "x.bookings.markNoShow": { kind: "mutation" } & Io<typeof markNoShow>;
  "x.bookings.markAll": { kind: "mutation" } & Io<typeof markAll>;
  // The day of a class (stage 173).
  "x.bookings.letBackIn": { kind: "mutation" } & Io<typeof letBackIn>;
  "x.bookings.setGroup": { kind: "mutation" } & Io<typeof setGroup>;
  "x.bookings.smallClasses": { kind: "query" } & Io<typeof smallClasses>;
  "x.bookings.keepClass": { kind: "mutation" } & Io<typeof keepClass>;
  "x.bookings.classCoachAdd": { kind: "mutation" } & Io<typeof classCoachAdd>;
  "x.bookings.classCoachRemove": { kind: "mutation" } & Io<typeof classCoachRemove>;
  "x.bookings.nextClasses": { kind: "query" } & Io<typeof nextClasses>;
  "x.bookings.stoppedComing": { kind: "query" } & Io<typeof stoppedComing>;
  "x.bookings.stoppedDone": { kind: "mutation" } & Io<typeof stoppedDone>;
  /** The profile pictures of people staff may read: an address each, for them alone. */
  "photo.profile.get": {
    kind: "query";
    input: { people?: string[] };
    output: { items: { person: string; url: string; smallUrl: string | null }[] };
  };
  "x.bookings.move": { kind: "mutation" } & Io<typeof move>;
  "x.bookings.cancelClass": { kind: "mutation" } & Io<typeof cancelClass>;
  // What to bring and the house rules (stage 179).
  "x.bookings.whatToBring": { kind: "query" } & Io<typeof whatToBring>;
  "x.bookings.houseRules": { kind: "query" } & Io<typeof houseRules>;
  "x.bookings.changeGear": { kind: "mutation" } & Io<typeof changeGear>;
  "x.bookings.gearPaid": { kind: "mutation" } & Io<typeof gearPaid>;
  "x.bookings.bringSetup": { kind: "query" } & Io<typeof bringSetup>;
  "x.bookings.houseRulesSave": { kind: "mutation" } & Io<typeof houseRulesSave>;
  "x.bookings.gearSave": { kind: "mutation" } & Io<typeof gearSave>;
  "x.bookings.bringSave": { kind: "mutation" } & Io<typeof bringSave>;
  "x.bookings.bringRemove": { kind: "mutation" } & Io<typeof bringRemove>;
  // Staff: who coaches, and one class's coach changed (the host tells who it concerns).
  "record.list": {
    kind: "query";
    input: { object: string; filter?: unknown; sort?: unknown; limit?: number };
    output: { items: { id: string; values: Record<string, unknown> }[] };
  };
  "record.update": {
    kind: "mutation";
    input: { object: string; id: string; values: Record<string, unknown> };
    output: { id: string; values: Record<string, unknown> };
  };
  // Streams and the classes in them (stage 102, ADR 1350): a stream is made, changed and removed
  // as a record; a class is added by the pack's tool, with its weekly times.
  "x.bookings.streams": { kind: "query" } & Io<typeof streams>;
  // Class settings (stage 153, ADR 2132): Bookings' settings, a class type's own rules, and the
  // windows of the plans and passes where Memberships is installed.
  "extensionSettings.list": {
    kind: "query";
    input: { extension?: string };
    output: { items: ExtensionSettings[] };
  };
  "extensionSettings.update": {
    kind: "mutation";
    input: { extension: string; values: SettingChanges };
    output: ExtensionSettings;
  };
  // What differs at a location (stage 168, ADR 2280): the open locations, and each one's own values.
  "location.list": {
    kind: "query";
    input: Record<string, never>;
    output: { items: { id: string; name: string; state: string }[] };
  };
  "location.values.list": {
    kind: "query";
    input: { of?: ValuesOf };
    output: { items: { of: ValuesOf; field: string; location: string; value: ValueAt }[] };
  };
  "location.values.set": {
    kind: "mutation";
    input: { of: ValuesOf; field: string; location: string; value: ValueAt | null };
    output: unknown;
  };
  "record.get": {
    kind: "query";
    input: { object: string; id: string };
    output: { id: string; values: Record<string, unknown> };
  };
  "settings.get": { kind: "query"; input: Record<string, never>; output: { baseCurrency: string } };
  "x.bookings.classAdd": { kind: "mutation" } & Io<typeof classAdd>;
  "x.bookings.classOnce": { kind: "mutation" } & Io<typeof classOnce>;
  "x.bookings.classTimes": { kind: "mutation" } & Io<typeof classTimes>;
  "x.bookings.classMove": { kind: "mutation" } & Io<typeof classMove>;
  "x.bookings.closeGym": { kind: "mutation" } & Io<typeof closeGym>;
  "x.bookings.openGym": { kind: "mutation" } & Io<typeof openGym>;
  "record.create": {
    kind: "mutation";
    input: { object: string; values: Record<string, unknown> };
    output: { id: string };
  };
  "record.delete": {
    kind: "mutation";
    input: { object: string; id: string };
    output: unknown;
  };
  // The member's own check-in code and PIN (stage 51 step 3, ADR 0783): the platform's, in the
  // shapes packages/core gives them. me.code is a write (it makes the sign-in's code the first
  // time), so the client calls it as a mutation; useMyCode reads it as a query.
  // When a room of its own hours is open (stage 145), set on the Rooms screen (stage 158).
  "openingHours.get": {
    kind: "query";
    input: Record<string, never>;
    output: {
      things: { object: string; id: string; as: string; own: HoursStretch[] | null }[];
    };
  };
  "openingHours.set": {
    kind: "mutation";
    input: {
      things: { object: string; id: string; as: "own"; own: HoursStretch[] }[];
    };
    output: { ok: true };
  };
  "me.code": {
    kind: "mutation";
    input: Record<string, never>;
    output: {
      codes: { givenName: string | null; own: boolean; payload: string; secret: string | null }[];
      refreshAt: string;
      algorithm: { kind: "totp"; hash: "SHA-1"; periodSeconds: number; digits: number };
    };
  };
  // A date of birth, asked for where the host needs one (stage 144): the member's own or that of a
  // child linked to them, given once; and staff's, with a list's ages for today.
  "me.birthDate.set": {
    kind: "mutation";
    input: { birthDate: string; personId?: string | undefined };
    output: { birthDate: string | null; age: number | null };
  };
  "person.birthDate.set": {
    kind: "mutation";
    input: { personId: string; birthDate: string | null };
    output: { personId: string; birthDate: string | null; age: number | null };
  };
  "person.ages": {
    kind: "query";
    input: { personIds: string[] };
    output: { ages: { personId: string; age: number | null }[] };
  };
  "me.pin.set": { kind: "mutation"; input: { pin: string }; output: { set: true } };
  // A class every week, and changing to another time (stage 166): a member's own, and the desk's.
  // Which adult comes with a child, and changing it (stage 167).
  "x.bookings.withAdult": { kind: "query" } & Io<typeof withAdult>;
  "x.bookings.setAdult": { kind: "mutation" } & Io<typeof setAdult>;
  "x.bookings.repeats": { kind: "query" } & Io<typeof repeats>;
  "x.bookings.repeatFor": { kind: "query" } & Io<typeof repeatFor>;
  "x.bookings.repeatSet": { kind: "mutation" } & Io<typeof repeatSet>;
  "x.bookings.bookDates": { kind: "mutation" } & Io<typeof bookDates>;
  "x.bookings.repeatSkip": { kind: "mutation" } & Io<typeof repeatSkip>;
  "x.bookings.repeatStop": { kind: "mutation" } & Io<typeof repeatStop>;
  "x.bookings.repeatFollow": { kind: "mutation" } & Io<typeof repeatFollow>;
  "x.bookings.changeOptions": { kind: "query" } & Io<typeof changeOptions>;
  "x.bookings.change": { kind: "mutation" } & Io<typeof change>;
  "x.bookings.repeatsFor": { kind: "query" } & Io<typeof repeatsFor>;
  "x.bookings.repeatSetFor": { kind: "mutation" } & Io<typeof repeatSetFor>;
  "x.bookings.repeatStopFor": { kind: "mutation" } & Io<typeof repeatStopFor>;
  // One to ones (stage 152): a member's own, a coach's own day, the gym's set-up.
  "x.bookings.oneToOnes": { kind: "query" } & Io<typeof oneToOnes>;
  "x.bookings.oneToOneTimes": { kind: "query" } & Io<typeof oneToOneTimes>;
  "x.bookings.oneToOneCheck": { kind: "query" } & Io<typeof oneToOneCheck>;
  "x.bookings.bookOneToOne": { kind: "mutation" } & Io<typeof bookOneToOne>;
  "x.bookings.myOneToOnes": { kind: "query" } & Io<typeof myOneToOnes>;
  "x.bookings.cancelOneToOne": { kind: "mutation" } & Io<typeof cancelOneToOne>;
  "x.bookings.moveOneToOne": { kind: "mutation" } & Io<typeof moveOneToOne>;
  "x.bookings.coachOneToOnes": { kind: "query" } & Io<typeof coachOneToOnes>;
  "x.bookings.coachOneToOne": { kind: "query" } & Io<typeof coachOneToOne>;
  "x.bookings.coachMark": { kind: "mutation" } & Io<typeof coachMark>;
  "x.bookings.coachTimes": { kind: "query" } & Io<typeof coachTimes>;
  "x.bookings.coachBookNext": { kind: "mutation" } & Io<typeof coachBookNext>;
  "x.bookings.oneToOneSetup": { kind: "query" } & Io<typeof oneToOneSetup>;
  "x.bookings.oneToOneSave": { kind: "mutation" } & Io<typeof oneToOneSave>;
  "x.bookings.oneToOnePaid": { kind: "mutation" } & Io<typeof oneToOnePaid>;
  // The same time every week, stand-ins, whose coach is whose and regular reviews (stage 174).
  "x.bookings.myWeeklyTimes": { kind: "query" } & Io<typeof myWeeklyTimes>;
  "x.bookings.stopWeeklyTime": { kind: "mutation" } & Io<typeof stopWeeklyTime>;
  "x.bookings.coachWeeklyTimes": { kind: "query" } & Io<typeof coachWeeklyTimes>;
  "x.bookings.coachHoldWeekly": { kind: "mutation" } & Io<typeof coachHoldWeekly>;
  "x.bookings.coachStopWeekly": { kind: "mutation" } & Io<typeof coachStopWeekly>;
  "x.bookings.weeklyTimesFor": { kind: "query" } & Io<typeof weeklyTimesFor>;
  "x.bookings.weeklyTimeStop": { kind: "mutation" } & Io<typeof weeklyTimeStop>;
  "x.bookings.coverNeeded": { kind: "query" } & Io<typeof coverNeeded>;
  "x.bookings.coverBookings": { kind: "query" } & Io<typeof coverBookings>;
  "x.bookings.coverSave": { kind: "mutation" } & Io<typeof coverSave>;
  "x.bookings.myCoach": { kind: "query" } & Io<typeof myCoach>;
  "x.bookings.askAboutCoach": { kind: "mutation" } & Io<typeof askAboutCoach>;
  "x.bookings.takeBackCoachAsk": { kind: "mutation" } & Io<typeof takeBackCoachAsk>;
  "x.bookings.coachAsks": { kind: "query" } & Io<typeof coachAsks>;
  "x.bookings.answerCoachAsk": { kind: "mutation" } & Io<typeof answerCoachAsk>;
  "x.bookings.personCoach": { kind: "query" } & Io<typeof personCoach>;
  "x.bookings.personCoachSave": { kind: "mutation" } & Io<typeof personCoachSave>;
  "x.bookings.coachReviews": { kind: "query" } & Io<typeof coachReviews>;
  // A page about each coach (stage 186): what members read, a coach's own words, the gym's yes.
  "x.bookings.coaches": { kind: "query" } & Io<typeof coaches>;
  "x.bookings.coachPage": { kind: "query" } & Io<typeof coachPage>;
  "x.bookings.myCoachPage": { kind: "query" } & Io<typeof myCoachPage>;
  "x.bookings.myCoachPageSave": { kind: "mutation" } & Io<typeof myCoachPageSave>;
  "x.bookings.coachWords": { kind: "query" } & Io<typeof coachWords>;
  "x.bookings.coachWordsCheck": { kind: "mutation" } & Io<typeof coachWordsCheck>;
  // Rooms (stage 158): a member's own, the desk's and the set-up.
  "x.bookings.rooms": { kind: "query" } & Io<typeof rooms>;
  "x.bookings.roomTimes": { kind: "query" } & Io<typeof roomTimes>;
  "x.bookings.roomCheck": { kind: "query" } & Io<typeof roomCheck>;
  "x.bookings.bookRoom": { kind: "mutation" } & Io<typeof bookRoom>;
  "x.bookings.myRooms": { kind: "query" } & Io<typeof myRooms>;
  "x.bookings.cancelRoom": { kind: "mutation" } & Io<typeof cancelRoom>;
  "x.bookings.moveRoom": { kind: "mutation" } & Io<typeof moveRoom>;
  "x.bookings.roomDay": { kind: "query" } & Io<typeof roomDay>;
  "x.bookings.roomSlots": { kind: "query" } & Io<typeof roomSlots>;
  "x.bookings.roomFor": { kind: "mutation" } & Io<typeof roomFor>;
  "x.bookings.roomMoveFor": { kind: "mutation" } & Io<typeof roomMoveFor>;
  "x.bookings.roomCancelFor": { kind: "mutation" } & Io<typeof roomCancelFor>;
  "x.bookings.roomPaid": { kind: "mutation" } & Io<typeof roomPaid>;
  "x.bookings.roomBlock": { kind: "mutation" } & Io<typeof roomBlock>;
  "x.bookings.roomUnblock": { kind: "mutation" } & Io<typeof roomUnblock>;
  "x.bookings.roomSetup": { kind: "query" } & Io<typeof roomSetup>;
  "x.bookings.roomSave": { kind: "mutation" } & Io<typeof roomSave>;
};

/** Somebody who has asked for a place, as staff read it on Today. */
export type PlaceAsk = Out<"x.bookings.placeAsks">["asks"][number];

/** The levels and skills something can need first, as the host lists them. */
export type NeedsChoices = {
  of: string;
  label: string;
  id: string | null;
  title: string | null;
  ordered: boolean;
  items: { id: string; title: string }[];
}[];

type Name = keyof BookingsOperations & string;
type In<N extends Name> = BookingsOperations[N]["input"];
type Out<N extends Name> = BookingsOperations[N]["output"];

export type Timetable = Out<"x.bookings.timetable">;
export type TimetableClass = Timetable["classes"][number];
export type MyBookings = Out<"x.bookings.mine">;
export type MyBooking = MyBookings["bookings"][number];
export type Family = Out<"x.bookings.family">;
export type FamilyPerson = Family["people"][number];
export type BookResult = Out<"x.bookings.book">;
export type CancelResult = Out<"x.bookings.cancel">;
export type AnswerResult = Out<"x.bookings.answerFreePlace">;
export type DayView = Out<"x.bookings.day">;
export type StreamsView = Out<"x.bookings.streams">;
export type ClassListView = Out<"x.bookings.classList">;
export type RosterView = Out<"x.bookings.roster">;
export type MarkResult = Out<"x.bookings.markAttended">;
export type BookForResult = Out<"x.bookings.bookFor">;
/** A rule a booking passes, in words, that staff may go past. */
export type RulePassed = Extract<BookForResult, { result: "confirm" }>["rules"][number];
/** Someone in two classes at once. */
export type Clash = Extract<Out<"x.bookings.classMove">, { result: "changed" }>["clashes"][number];
export type BuyResult = Out<"x.bookings.buy">;
/** The classes someone new can book free, and what the form asks (stage 187). */
export type FreeClasses = Out<"x.bookings.freeClasses">;
/** The next class each of some people is booked into, for staff. */
export type NextClasses = Out<"x.bookings.nextClasses">;
export type FoundPeople = Out<"x.bookings.findPeople">;
export type MyCode = Out<"me.code">;

/**
 * The digits of a check-in code's payload (`<code id>.<digits>`), as a member reads them out at
 * a desk without a scanner: in two groups ("4829 1573").
 */
export function codeDigits(payload: string): string {
  const digits = payload.slice(payload.lastIndexOf(".") + 1);
  const half = Math.ceil(digits.length / 2);
  return `${digits.slice(0, half)} ${digits.slice(half)}`.trim();
}

/** The whole seconds from `now` until `at` (an ISO time), never below 0. */
export function secondsUntil(at: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(at) - now) / 1000));
}

const onSale = (object: string) => ({
  object,
  filter: { field: "status", op: "eq", value: "on_sale" },
  sort: { field: "title", direction: "asc" },
  limit: 100,
});

/** The client of every operation this entry calls (ADR 0453). */
export type BookingsClient = PackClient<BookingsOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

/**
 * Today's date in a zone and the viewer's own zone, as every screen reads them
 * (`@composable-os/client`, issue #577).
 */
export { todayIn, viewerTimeZone } from "@composable-os/client";
export {
  clockLine,
  daysLine,
  STREAM_COLOURS,
  STREAM_ICONS,
  type StreamColour,
  type StreamIcon,
  streamHex,
  streamInk,
} from "../streams.ts";
export * from "./adults.ts";
export * from "./coach-pages.ts";
export * from "./finder.ts";
export * from "./misses.ts";
export * from "./one-to-ones.ts";
export * from "./one-to-ones-extras.ts";
export * from "./repeats.ts";
export * from "./rooms.ts";
export * from "./timetable.ts";
export * from "./waitlist.ts";

/** A class as the host says where it is: the location is null while the business has one. */
type Somewhere = { location?: { name: string | null } | null };
/**
 * The zone's name after a time ("AEDT"), when the class is at one of several locations and this
 * device's clock says another time there (stage 168); else empty.
 */
function zoneAfter(iso: string, klass: Somewhere & { timeZone: string | null }): string {
  const zone = klass.timeZone;
  if (!klass.location || !zone || sameWallClock(iso, zone, viewerTimeZone())) return "";
  return ` ${formatZone(iso, zone)}`;
}

/** Where a class is: "Studio 2, Harbour Road"; the room alone while there is one location. */
export function whereLabel(
  klass: Somewhere & { room?: { name: string | null } | string | null },
): string {
  const room = typeof klass.room === "string" ? klass.room : klass.room?.name;
  return [room, klass.location?.name].filter(Boolean).join(", ");
}

/** A class's start and end in its own zone ("Tue 3 Mar, 6:00 am–7:00 am"), for display. */
export function classTime(
  klass: Somewhere & { startsAt: string | null; endsAt: string | null; timeZone: string | null },
  locale?: string,
): string {
  if (!klass.startsAt) return "";
  const zone = klass.timeZone;
  const day = formatDay(klass.startsAt, { zone, weekday: "short", year: false, locale });
  const range = formatClockRange(klass.startsAt, klass.endsAt, zone);
  return `${day}, ${range}${zoneAfter(klass.startsAt, klass)}`;
}

/** How full a class is, for staff: "7 of 12" (places taken of its places), "7 booked" when unlimited. */
export function takenLabel(klass: {
  booked: number;
  places: number | null;
  day?: Pick<ClassDay, "turnUp" | "limit" | "over" | "short">;
}): string {
  const { day } = klass;
  if (day?.turnUp) {
    return klass.booked
      ? t("gym.staffClass.here", { count: klass.booked })
      : t("gym.staffClass.turnUp");
  }
  // Fewer than its places while its staff members take fewer (stage 173).
  const most = day?.limit ?? klass.places;
  const taken = most == null ? `${klass.booked} booked` : `${klass.booked} of ${most}`;
  if (day?.over) return t("gym.staffClass.over", { taken, count: day.over });
  return day?.short ? t("gym.small.chip", { taken, needs: day.short.needs }) : taken;
}

/** "7 of 12 booked", for a line that says nothing else of it. */
export function bookedLabel(klass: Parameters<typeof takenLabel>[0]): string {
  const taken = takenLabel(klass);
  const plain = !klass.day?.turnUp && !klass.day?.over && !klass.day?.short;
  return plain && klass.places != null ? `${taken} booked` : taken;
}

/** Whether staff should look at a class before its day: too few people, or too many. */
export const wantsALook = (klass: {
  state: string | null;
  day: Pick<ClassDay, "over" | "short">;
}) => klass.state === "scheduled" && (klass.day.over > 0 || klass.day.short !== null);

/** What a class's places say ("5 places left", "Full"), from the host's numbers. */
export function placesLabel(places: TimetableClass["places"]): string {
  if (places.status === "sold_out") return "Full";
  if (places.available === undefined || places.available === null) return "Places available";
  return places.available === 1 ? "1 place left" : `${places.available} places left`;
}

/** "5 of 14 places left": a class's places left of how many, as the host told them ("Full"). */
export function placesOfLabel(places: TimetableClass["places"]): string {
  const left = places.available;
  if (places.status === "sold_out" || left == null || places.places == null) {
    return placesLabel(places);
  }
  return `${left} of ${places.places} ${left === 1 && places.places === 1 ? "place" : "places"} left`;
}

/** A class's places left as a value beside its label: "5 of 14", "None of 14" ("Full"). */
export function placesOf(places: TimetableClass["places"]): string {
  if (places.places == null) return placesLabel(places);
  if (places.status === "sold_out") return `None of ${places.places}`;
  if (places.available == null) return placesLabel(places);
  return `${places.available} of ${places.places}`;
}

/**
 * Until when a place booked now is cancelled in time, as the host said (`cancelBy`): "Cancel for
 * free until 2:30 pm today", "… until Thu 10 Dec, 2:00 am"; "A cancel now is late" once it has
 * passed; empty when the host did not say.
 */
export function cancelFreeLabel(
  klass: Pick<TimetableClass, "cancelBy" | "timeZone">,
  locale?: string,
  now: Date = new Date(),
): string {
  if (!klass.cancelBy) return "";
  if (Date.parse(klass.cancelBy) <= now.getTime()) return "A cancel now is late";
  const until = cancelByLabel({ state: "booked", ...klass }, locale);
  return `Cancel for free ${until.charAt(0).toLowerCase()}${until.slice(1)}`;
}

/**
 * For a class not booked yet, until when a booking made now is cancelled in time ("Until 2:30 pm
 * today"); "Late cancellation now" once that has passed; empty when the host did not say.
 */
export function cancelByOf(
  klass: Pick<TimetableClass, "cancelBy" | "timeZone">,
  locale?: string,
  now: Date = new Date(),
): string {
  if (!klass.cancelBy) return "";
  const late = Date.parse(klass.cancelBy) <= now.getTime();
  return cancelByLabel(
    { state: "booked", cancelBy: late ? null : klass.cancelBy, timeZone: klass.timeZone },
    locale,
  );
}

/** Whether a full class's waitlist still takes people: until the time the host said it closes. */
export function waitlistOpen(
  klass: Pick<TimetableClass, "waitlist">,
  now: Date = new Date(),
): boolean {
  const at = klass.waitlist?.closesAt;
  return !at || Date.parse(at) > now.getTime();
}

/** "Full · 1 waiting": a class's places and, once it is full, how many wait (the host's count). */
export function placesAndWaiting(klass: Pick<TimetableClass, "places" | "waitlist">): string {
  const waiting = klass.waitlist?.waiting ?? 0;
  const places = placesLabel(klass.places);
  return klass.places.status === "sold_out" && waiting > 0
    ? `${places} · ${waiting} waiting`
    : places;
}

/** "Wed 9 Dec, 3:30 pm": until when a class's waitlist moves people in, in its own zone. */
export function waitlistCloses(
  klass: Pick<TimetableClass, "waitlist" | "timeZone">,
  locale?: string,
): string {
  const at = klass.waitlist?.closesAt;
  if (!at) return "";
  const zone = klass.timeZone;
  return `${formatDay(at, { zone, weekday: "short", year: false, locale })}, ${formatClock(at, zone)}`;
}

/**
 * The message to show for a refusal the host gave: it says when booking opens itself, and the plans
 * that do have the class are named in the member's words.
 */
export function refusalMessage(result: {
  message: string;
  reason?: string;
  plans?: { name: string | null }[] | undefined;
}): string {
  if (result.reason === "not_in_plan") {
    const plans = (result.plans ?? []).flatMap((p) => p.name ?? []);
    return plans.length
      ? t("gym.bookings.notInPlanSee", { plans: namesInWords(plans, "or") })
      : t("gym.bookings.notInPlan");
  }
  return result.message;
}

/** "Paid. Booked: Kettlebells, Thu 5 Feb, 6:00 pm": a class paid for on its own. */
export const classPaidWords = (
  klass: { title: string | null; startsAt: string | null; timeZone: string | null },
  forName?: string | null,
): string =>
  t("gym.oneToOne.paidAnd", {
    booked: t("gym.bookings.bookedNamed", {
      className: [klass.title ?? "Class", forName].filter(Boolean).join(" for "),
      when: startsLabel(klass),
    }),
  });

/**
 * "Booking opens Thu 8:00 am": on a class nobody can book yet, before anyone presses it; with its
 * date when that is not within the week. Empty once it is open, and when the host did not say.
 */
export function opensLabel(
  klass: Pick<TimetableClass, "opensAt" | "timeZone">,
  now: Date = new Date(),
  locale?: string,
): string {
  const at = klass.opensAt;
  if (!at || Date.parse(at) <= now.getTime()) return "";
  const zone = klass.timeZone;
  const near = Date.parse(at) - now.getTime() < 6 * 86_400_000;
  const day =
    dateIn(at, zone) === dateIn(now.toISOString(), zone)
      ? "today"
      : near
        ? formatDay(at, { zone, weekday: "short", month: false, year: false, locale }).split(" ")[0]
        : `${formatDay(at, { zone, weekday: "short", year: false, locale })},`;
  return `Booking opens ${day} ${formatClock(at, zone)}`;
}

/**
 * How long until the next of these classes opens (ms), for a screen left open on the minute: null
 * when none opens within a day.
 */
export function nextOpening(
  classes: readonly Pick<TimetableClass, "opensAt">[] | undefined,
  now: number = Date.now(),
): number | null {
  const waits = (classes ?? [])
    .map((klass) => (klass.opensAt ? Date.parse(klass.opensAt) - now : 0))
    .filter((ms) => ms > 0 && ms < 86_400_000);
  return waits.length ? Math.min(...waits) : null;
}

/** A class's ages in words, as staff set them: "Ages 6 to 12"; empty when it is for everyone. */
export function agesLine(ages: StreamsView["unstreamed"][number]["ages"]): string {
  return ageWords(ages) ?? "";
}

/** How old someone on a staff list is: "15 years old", or that there is no date of birth. */
export function agedLabel(age: number | null | undefined): string {
  if (age === undefined) return "";
  return age === null ? "No date of birth" : `${age} ${age === 1 ? "year" : "years"} old`;
}

/** An amount the host gave in the minor unit, as a buyer reads it: `$25.00`. Display only. */
export { formatMinor as formatAmount } from "@composable-os/client";

/**
 * The member's own place in a class, if any: booked, or marked as come (which is cancelled no
 * more). It stands in place of Book, and it is what the class's online link is given for.
 */
export function bookingFor(
  classId: string,
  bookings: readonly MyBooking[] | undefined,
): MyBooking | undefined {
  return bookings?.find((b) => b.classId === classId && hasPlace(b));
}

/** Whether a booking is a place in its class: booked, or marked as come. */
export const hasPlace = (b: Pick<MyBooking, "state">): boolean =>
  b.state === "booked" || b.state === "attended";

/** The member's place on a class's waitlist, if they wait for one. */
export function waitingFor(
  classId: string,
  bookings: readonly MyBooking[] | undefined,
): MyBooking | undefined {
  return bookings?.find((b) => b.classId === classId && b.state === "waiting");
}

/** A day's heading over its classes: "Today, Tue 8 Dec", "Tomorrow, Wed 9 Dec", "Thu 10 Dec". */
export function dayHeading(date: string, zone: string | null, locale?: string): string {
  const today = todayIn(zone);
  const day = formatDay(date, { weekday: "short", year: false, locale });
  if (date === today) return `Today, ${day}`;
  if (date === addDays(today, 1)) return `Tomorrow, ${day}`;
  return day;
}

/** A moment's day near today in a zone: "Today", "Tomorrow", "Yesterday", else "Thu 10 Dec". */
export function nearDay(iso: string, zone: string | null, locale?: string): string {
  const date = dateIn(iso, zone);
  const today = todayIn(zone);
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatDay(date, { weekday: "short", year: false, locale });
}

/** When a class starts, as a sentence says it: "today 6:30 pm", "Thu 10 Dec, 6:00 am". */
export function startsLabel(
  klass: Somewhere & { startsAt: string | null; timeZone: string | null },
  locale?: string,
): string {
  if (!klass.startsAt) return "";
  const day = nearDay(klass.startsAt, klass.timeZone, locale);
  const clock = `${formatClock(klass.startsAt, klass.timeZone)}${zoneAfter(klass.startsAt, klass)}`;
  return day === "Today" || day === "Tomorrow"
    ? `${day.toLowerCase()} ${clock}`
    : `${day}, ${clock}`;
}

/** When a booking was made, in its class's zone: "Today, 2:06 pm", "Mon 7 Dec, 9:15 am". */
export function bookedAtLabel(
  booking: { bookedAt: string | null; timeZone: string | null },
  locale?: string,
): string {
  if (!booking.bookedAt) return "";
  const day = nearDay(booking.bookedAt, booking.timeZone, locale);
  return `${day}, ${formatClock(booking.bookedAt, booking.timeZone)}`;
}

/**
 * Until when cancelling a booking gives the class back, as the host said (`cancelBy`): "Until
 * 2:30 pm today", "Until 2:00 am tomorrow", "Until Thu 10 Dec, 2:00 am"; "Late cancellation now"
 * once a cancel keeps the class. Once a cancel is late and the
 * host says since when (`freeEnded`): "Ended 1:30 pm". Empty for a booking that is not booked.
 */
export function cancelByLabel(
  booking: {
    state: string | null;
    cancelBy: string | null;
    freeEnded?: string | null;
    timeZone: string | null;
  },
  locale?: string,
): string {
  if (booking.state !== "booked") return "";
  const zone = booking.timeZone;
  if (!booking.cancelBy) {
    if (!booking.freeEnded) return "Late cancellation now";
    const at = formatClock(booking.freeEnded, zone);
    const on = nearDay(booking.freeEnded, zone, locale);
    const time = on === "Today" ? at : `${on}, ${at}`;
    return t("gym.bookings.freeEnded", { time });
  }
  const clock = formatClock(booking.cancelBy, zone);
  const day = nearDay(booking.cancelBy, zone, locale);
  if (day === "Today" || day === "Tomorrow") return `Until ${clock} ${day.toLowerCase()}`;
  return `Until ${day}, ${clock}`;
}

/**
 * Until when a booking may be changed for free, on its own page, where the class's day is already
 * said: "Until 2:00 pm that day", "No longer"; another day as `cancelByLabel` says it.
 */
export function freeToChangeLabel(
  booking: Pick<MyBooking, "state" | "cancelBy" | "timeZone" | "startsAt"> &
    Partial<Pick<MyBooking, "freeEnded">>,
  locale?: string,
): string {
  const zone = booking.timeZone;
  const by = booking.cancelBy;
  if (booking.state !== "booked") return "";
  if (!by) {
    return booking.freeEnded
      ? cancelByLabel(booking, locale)
      : t("gym.app.booking.freeToChangeNoLonger");
  }
  if (!booking.startsAt) return cancelByLabel(booking, locale);
  const day = dateIn(by, zone);
  return day === dateIn(booking.startsAt, zone) && day !== todayIn(zone)
    ? t("gym.app.booking.freeToChangeThatDay", { time: formatClock(by, zone) })
    : cancelByLabel(booking, locale);
}

/** A place in a queue: 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/**
 * "60 min · Tess Walker": how long a class runs and who coaches it. With the stream it is in
 * (stage 102), that first: "Mobility · 60 min · Tess Walker".
 */
export function lengthAndCoach(
  klass: { startsAt: string | null; endsAt: string | null },
  coach: string | null | undefined,
  stream?: string | null,
  /** Said where a list holds more than one location's. */
  location?: string | null,
): string {
  const minutes =
    klass.startsAt && klass.endsAt
      ? (Date.parse(klass.endsAt) - Date.parse(klass.startsAt)) / 60_000
      : null;
  return [stream, formatMinutes(minutes), coach, location].filter(Boolean).join(" · ");
}

/** "6:30 pm · Lift & Build": when a class starts, in its own zone, and what it is. */
export function timeAndTitle(
  klass: Somewhere & { startsAt: string | null; timeZone: string | null; title: string | null },
): string {
  const clock = klass.startsAt
    ? `${formatClock(klass.startsAt, klass.timeZone)}${zoneAfter(klass.startsAt, klass)}`
    : "";
  return [clock, klass.title ?? "Class"].filter(Boolean).join(" · ");
}

/** Classes (or bookings) by the day they are on, in their own zone, in the order given. */
export function byDay<T extends { startsAt: string | null; timeZone: string | null }>(
  items: readonly T[],
): { date: string; label: string; items: T[] }[] {
  const days: { date: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const date = dateIn(item.startsAt, item.timeZone);
    let day = days.find((d) => d.date === date);
    if (!day) {
      day = { date, label: dayHeading(date, item.timeZone), items: [] };
      days.push(day);
    }
    day.items.push(item);
  }
  return days;
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/**
 * The operations each hook calls (ADR 0453). A customer's client gets the member's hooks (the
 * timetable, book, cancel, mine), the public's only the timetable and a class, the staff client
 * all of them.
 */
export const BOOKINGS_HOOKS_CALL = {
  useTimetable: ["x.bookings.timetable"],
  useClass: ["x.bookings.classGet"],
  useMyBookings: ["x.bookings.mine"],
  useFamily: ["me.family"],
  useBook: ["x.bookings.book"],
  useCancel: ["x.bookings.cancel"],
  useLeaveWaitlist: ["x.bookings.leaveWaitlist"],
  useGoing: ["x.bookings.going"],
  useAskPlace: ["x.bookings.askPlace"],
  useTakeBackAsk: ["x.bookings.takeBackAsk"],
  usePlaceAsks: ["x.bookings.placeAsks"],
  useAnswerPlace: ["x.bookings.answerPlace"],
  useNeedsChoices: ["needs.choices"],
  useJoinLink: ["x.bookings.joinLink"],
  useAnswerFreePlace: ["x.bookings.answerFreePlace"],
  useTellMe: ["x.bookings.tellMeIfPlaceOpens"],
  useDay: ["x.bookings.day"],
  useDayLocations: ["x.bookings.dayLocations"],
  useClassList: ["x.bookings.classList"],
  useBookFor: ["x.bookings.bookFor"],
  useCancelFor: ["x.bookings.cancelFor"],
  useReturnUse: ["x.bookings.returnUse"],
  useMissed: ["x.bookings.missed"],
  useClassMisses: ["access.mine", "x.bookings.missed"],
  useLetOff: ["x.bookings.letOff"],
  useMyMisses: ["x.bookings.myMisses"],
  useFindPeople: ["x.bookings.findPeople"],
  // Paying for one class (a drop-in): a purchase, so web only (native blocks are noPurchase).
  useBuy: ["x.bookings.buy", "order.checkout"],
  useFreeClasses: ["x.bookings.freeClasses"],
  useBookFree: ["x.bookings.bookFree"],
  useRoster: ["x.bookings.roster"],
  useCareOf: ["x.bookings.careOf"],
  useMarkAttended: ["x.bookings.markAttended"],
  useUndoAttended: ["x.bookings.undoAttended"],
  useMarkNoShow: ["x.bookings.markNoShow"],
  useMarkAll: ["x.bookings.markAll"],
  useFaces: ["photo.profile.get"],
  useLetBackIn: ["x.bookings.letBackIn"],
  useSetGroup: ["x.bookings.setGroup"],
  useSmallClasses: ["x.bookings.smallClasses"],
  useKeepClass: ["x.bookings.keepClass"],
  useClassCoachAdd: ["x.bookings.classCoachAdd"],
  useClassCoachRemove: ["x.bookings.classCoachRemove"],
  useNextClasses: ["x.bookings.nextClasses"],
  useStoppedComing: ["x.bookings.stoppedComing"],
  useStoppedDone: ["x.bookings.stoppedDone"],
  useMove: ["x.bookings.move"],
  useOfferPlace: ["x.bookings.offerPlace"],
  useMoveUp: ["x.bookings.moveUpWaitlist"],
  useCancelClass: ["x.bookings.cancelClass"],
  useCoaches: ["record.list"],
  useChangeClass: ["record.update"],
  useStreams: ["x.bookings.streams"],
  useLocations: ["location.shown"],
  useAddClass: ["x.bookings.classAdd"],
  useAddOneOff: ["x.bookings.classOnce"],
  useAddLabel: ["record.create"],
  useChangeTimes: ["x.bookings.classTimes"],
  useMoveClass: ["x.bookings.classMove"],
  useCloseGym: ["x.bookings.closeGym"],
  useOpenGym: ["x.bookings.openGym"],
  useAddStream: ["record.create"],
  useRemoveStream: ["record.delete"],
  useSettings: ["extensionSettings.list"],
  useSaveSettings: ["extensionSettings.update"],
  useLocationList: ["location.list"],
  useValuesAt: ["location.values.list"],
  useSaveValueAt: ["location.values.set"],
  usePlans: ["record.list"],
  usePassTypes: ["record.list"],
  useFirstClassType: ["record.list"],
  useClassType: ["record.get"],
  useSaveRecord: ["record.update"],
  useCurrency: ["settings.get"],
  useGiveBirthDate: ["me.birthDate.set"],
  ...SIGNING_HOOKS_CALL,
  useAddBirthDate: ["person.birthDate.set"],
  useAges: ["person.ages"],
  useMyCode: ["me.code"],
  useSetPin: ["me.pin.set"],
  useWithAdult: ["x.bookings.withAdult"],
  useSetAdult: ["x.bookings.setAdult"],
  useRepeats: ["x.bookings.repeats"],
  useRepeatFor: ["x.bookings.repeatFor"],
  useRepeatSet: ["x.bookings.repeatSet"],
  useBookDates: ["x.bookings.bookDates"],
  useRepeatSkip: ["x.bookings.repeatSkip"],
  useRepeatStop: ["x.bookings.repeatStop"],
  useRepeatFollow: ["x.bookings.repeatFollow"],
  useChangeOptions: ["x.bookings.changeOptions"],
  useChange: ["x.bookings.change"],
  useRepeatsFor: ["x.bookings.repeatsFor"],
  useRepeatSetFor: ["x.bookings.repeatSetFor"],
  useRepeatStopFor: ["x.bookings.repeatStopFor"],
  useOneToOnes: ["x.bookings.oneToOnes"],
  useOneToOneTimes: ["x.bookings.oneToOneTimes"],
  useOneToOneCheck: ["x.bookings.oneToOneCheck"],
  useBookOneToOne: ["x.bookings.bookOneToOne"],
  useMyOneToOnes: ["x.bookings.myOneToOnes"],
  useCancelOneToOne: ["x.bookings.cancelOneToOne"],
  useMoveOneToOne: ["x.bookings.moveOneToOne"],
  useCoachOneToOnes: ["x.bookings.coachOneToOnes"],
  useCoachOneToOne: ["x.bookings.coachOneToOne"],
  useCoachMark: ["x.bookings.coachMark"],
  useCoachTimes: ["x.bookings.coachTimes"],
  useCoachBookNext: ["x.bookings.coachBookNext"],
  useOneToOneSetup: ["x.bookings.oneToOneSetup"],
  useOneToOneSave: ["x.bookings.oneToOneSave"],
  useMyWeeklyTimes: ["x.bookings.myWeeklyTimes"],
  useStopWeeklyTime: ["x.bookings.stopWeeklyTime"],
  useCoachWeeklyTimes: ["x.bookings.coachWeeklyTimes"],
  useCoachHoldWeekly: ["x.bookings.coachHoldWeekly"],
  useCoachStopWeekly: ["x.bookings.coachStopWeekly"],
  useWeeklyTimesFor: ["x.bookings.weeklyTimesFor"],
  useWeeklyTimeStop: ["x.bookings.weeklyTimeStop"],
  useCoverNeeded: ["x.bookings.coverNeeded"],
  useCoverBookings: ["x.bookings.coverBookings"],
  useCoverSave: ["x.bookings.coverSave"],
  useMyCoach: ["x.bookings.myCoach"],
  useAskAboutCoach: ["x.bookings.askAboutCoach"],
  useTakeBackCoachAsk: ["x.bookings.takeBackCoachAsk"],
  useCoachAsks: ["x.bookings.coachAsks"],
  useAnswerCoachAsk: ["x.bookings.answerCoachAsk"],
  usePersonCoach: ["x.bookings.personCoach"],
  usePersonCoachSave: ["x.bookings.personCoachSave"],
  useCoachReviews: ["x.bookings.coachReviews"],
  useCoachList: ["x.bookings.coaches"],
  useCoachPage: ["x.bookings.coachPage"],
  useMyCoachPage: ["x.bookings.myCoachPage"],
  useSaveMyCoachPage: ["x.bookings.myCoachPageSave"],
  useCoachWords: ["x.bookings.coachWords"],
  useCheckCoachWords: ["x.bookings.coachWordsCheck"],
  useWhatToBring: ["x.bookings.whatToBring"],
  useHouseRules: ["x.bookings.houseRules"],
  useChangeGear: ["x.bookings.changeGear"],
  useGearPaid: ["x.bookings.gearPaid"],
  useBringSetup: ["x.bookings.bringSetup"],
  useHouseRulesSave: ["x.bookings.houseRulesSave"],
  useGearSave: ["x.bookings.gearSave"],
  useBringSave: ["x.bookings.bringSave"],
  useBringRemove: ["x.bookings.bringRemove"],
  useRooms: ["x.bookings.rooms"],
  useRoomTimes: ["x.bookings.roomTimes"],
  useRoomCheck: ["x.bookings.roomCheck"],
  useBookRoom: ["x.bookings.bookRoom"],
  useMyRooms: ["x.bookings.myRooms"],
  useCancelRoom: ["x.bookings.cancelRoom"],
  useMoveRoom: ["x.bookings.moveRoom"],
  useRoomDay: ["x.bookings.roomDay"],
  useRoomSlots: ["x.bookings.roomSlots"],
  useRoomFor: ["x.bookings.roomFor"],
  useRoomMoveFor: ["x.bookings.roomMoveFor"],
  useRoomCancelFor: ["x.bookings.roomCancelFor"],
  useRoomPaid: ["x.bookings.roomPaid"],
  useRoomBlock: ["x.bookings.roomBlock"],
  useRoomUnblock: ["x.bookings.roomUnblock"],
  useRoomSetup: ["x.bookings.roomSetup"],
  useRoomSave: ["x.bookings.roomSave"],
  useRoomHours: ["openingHours.get"],
  useRoomHoursSave: ["openingHours.set"],
  useClassTypes: ["record.list"],
  useTerms: ["record.list"],
  usePayWith: ["x.bookings.payWith"],
  useMakeUps: ["x.bookings.makeUps"],
  useMakeUpClasses: ["x.bookings.makeUpClasses"],
  useMakeUpsFor: ["x.bookings.makeUpsFor"],
  useMakeUpGive: ["x.bookings.makeUpGive"],
  useMakeUpTakeOff: ["x.bookings.makeUpTakeOff"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const bookings = createBookingsHooks({ useQuery, useMutation }, api)`. `api` is any generated
 * client: the customer's or the staff one. The hooks it cannot back are not there.
 */
export function createBookingsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, BOOKINGS_HOOKS_CALL, (api: BookingsClient) =>
    allBookingsHooks(react, api),
  );
}

function allBookingsHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: BookingsClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** The timetable between two times (default: the next 7 days). */
    useTimetable(input: In<"x.bookings.timetable"> = {}) {
      return useQuery(api.query("x.bookings.timetable", input));
    },
    /** One scheduled class. */
    useClass(input: In<"x.bookings.classGet">) {
      return useQuery(api.query("x.bookings.classGet", input));
    },
    /** The signed-in member's own bookings, or (with personId) a child's linked to them. */
    useMyBookings(input: In<"x.bookings.mine"> = {}) {
      return useQuery(api.query("x.bookings.mine", input));
    },
    /**
     * Who the member may book for: themselves and the children staff linked to them, read from
     * the host's own family (`me.family`, stage 48) in the `family` tool's shape.
     */
    useFamily() {
      const read = api.query("me.family", {});
      return useQuery({
        // Its own key under me.family's: a write that makes me.family stale refreshes it too.
        queryKey: [...read.queryKey, "bookings"],
        queryFn: async (): Promise<Family> => {
          const found = await read.queryFn();
          return {
            people: [
              { ...found.self, self: true },
              ...found.dependants.map((d) => ({ ...d, self: false })),
            ],
          };
        },
      });
    },
    /** Books the member into a class; the host answers booked, waiting (full) or why not. */
    useBook() {
      return useMutation(api.mutation("x.bookings.book"));
    },
    /** Cancels a booking: first the host's preview (in time or late), then with confirm. */
    useCancel() {
      return useMutation(api.mutation("x.bookings.cancel"));
    },
    /** Asks for a place in a class nobody books themselves; the business says yes or no. */
    useAskPlace() {
      return useMutation(api.mutation("x.bookings.askPlace"));
    },
    /** Takes back an ask nobody has answered. */
    useTakeBackAsk() {
      return useMutation(api.mutation("x.bookings.takeBackAsk"));
    },
    /** Staff: who has asked for a place and waits for an answer. */
    usePlaceAsks() {
      return useQuery(api.query("x.bookings.placeAsks", {}));
    },
    /** Staff: yes, which books them, or no. */
    useAnswerPlace() {
      return useMutation(api.mutation("x.bookings.answerPlace"));
    },
    /** Staff: the levels and skills a class type or a one to one can need first. */
    useNeedsChoices() {
      return useQuery(api.query("needs.choices", {}));
    },
    /** Takes the member off a class's waitlist (a booking that is waiting). */
    useLeaveWaitlist() {
      return useMutation(api.mutation("x.bookings.leaveWaitlist"));
    },
    /** Says yes or no to a place that came free for a waiter; the host answers whether it is theirs. */
    useAnswerFreePlace() {
      return useMutation(api.mutation("x.bookings.answerFreePlace"));
    },
    /** Turns on or off being told when a place opens in a full class, without joining its waitlist. */
    useTellMe() {
      return useMutation(api.mutation("x.bookings.tellMeIfPlaceOpens"));
    },
    /** Who is going to a class, of those who chose to be shown (`null`: no class is open). */
    useGoing(classId: string | null) {
      return useQuery({
        ...api.query("x.bookings.going", { classId: classId ?? "" }),
        enabled: classId !== null,
      });
    },
    /**
     * The online link of the member's own booking, asked for once the host's times say it is open
     * (`open`). Not kept once the screen is gone: it is given only to whoever is booked.
     */
    useJoinLink(input: In<"x.bookings.joinLink">, open: boolean) {
      return useQuery({
        ...api.query("x.bookings.joinLink", input),
        enabled: open,
        gcTime: 0,
      });
    },
    /** Staff: one local date's classes. */
    useDay(input: In<"x.bookings.day">) {
      return useQuery(api.query("x.bookings.day", input));
    },
    /** Staff: the locations a day can be narrowed to; none while the business has one. */
    useDayLocations() {
      return useQuery(api.query("x.bookings.dayLocations", {}));
    },
    /** Staff: a class's list. */
    useClassList(input: In<"x.bookings.classList">) {
      return useQuery(api.query("x.bookings.classList", input));
    },
    /** Staff: book anyone, a walk-in included. */
    useBookFor() {
      return useMutation(api.mutation("x.bookings.bookFor"));
    },
    /** Staff: cancel a booking, in time or late by the host's clock. */
    useCancelFor() {
      return useMutation(api.mutation("x.bookings.cancelFor"));
    },
    /** A person on the staff: give a booking's use back after the late point (destructive). */
    useReturnUse() {
      return useMutation(api.mutation("x.bookings.returnUse"));
    },
    /** Staff: the late cancels and no-shows of the last days, or one person's (stage 164). */
    useMissed(input: In<"x.bookings.missed"> = {}) {
      return useQuery(api.query("x.bookings.missed", input));
    },
    /**
     * One class's, for the class's list, which a coach opens too: asked for only when the host says
     * this person may read them (`access.mine`), as the front desk may and a coach alone may not.
     */
    useClassMisses(classId: string) {
      const access = useQuery(api.query("access.mine", { operations: ["x.bookings.missed"] }));
      return useQuery({
        ...api.query("x.bookings.missed", { classId }),
        enabled: Boolean(access.data?.operations.includes("x.bookings.missed")),
      });
    },
    /** A person on the staff lets someone off one, with a reason: `{ bookingId, reason }`. */
    useLetOff() {
      return useMutation(api.mutation("x.bookings.letOff"));
    },
    /** How many of the year's free late cancels the member, or a child of theirs, has used. */
    useMyMisses(input: In<"x.bookings.myMisses"> = {}) {
      return useQuery(api.query("x.bookings.myMisses", input));
    },
    /**
     * Pay for one class (a drop-in, web only): `start` has the host hold the place and start the
     * order; `checkout` opens the provider's page for it.
     */
    useBuy() {
      return {
        // A visitor's agreements (a name typed, a signature, health answers) go in this call:
        // not kept in the app's cache once it is over (stage 44).
        start: useMutation({ ...api.mutation("x.bookings.buy"), gcTime: 0 }),
        checkout: useMutation(api.mutation("order.checkout")),
      };
    },
    /** The classes someone who has never been can book free (stage 187). */
    useFreeClasses(input: In<"x.bookings.freeClasses"> = {}) {
      return useQuery(api.query("x.bookings.freeClasses", input));
    },
    /** Books one of them. What was typed is not kept in the app's cache once it is over. */
    useBookFree() {
      return useMutation({ ...api.mutation("x.bookings.bookFree"), gcTime: 0 });
    },
    /** Staff: People on file matching a name or email (at least two letters). */
    useFindPeople(input: In<"x.bookings.findPeople">) {
      return useQuery({
        ...api.query("x.bookings.findPeople", input),
        enabled: input.query.trim().length >= 2,
      });
    },
    /** A coach or staff: a class's list with names and marks (nothing of what anyone paid). */
    useRoster(input: In<"x.bookings.roster">) {
      return useQuery(api.query("x.bookings.roster", input));
    },
    /**
     * Whom to call for one person on a class, and a child's care details. A press, not a query: the
     * host records every read, so nothing reads it again by itself, and `reset` forgets it.
     */
    useCareOf() {
      return useMutation({
        mutationKey: ["x.bookings.careOf"],
        mutationFn: (input: In<"x.bookings.careOf">) =>
          api.query("x.bookings.careOf", input).queryFn(),
        gcTime: 0,
      });
    },
    /** A coach or staff: tick a name; the host says if someone ticked it first, and who. */
    useMarkAttended() {
      return useMutation(api.mutation("x.bookings.markAttended"));
    },
    /** A coach or staff: untick a name ticked by mistake. */
    useUndoAttended() {
      return useMutation(api.mutation("x.bookings.undoAttended"));
    },
    /** A coach or staff: mark a name as not come, once the class has started. */
    useMarkNoShow() {
      return useMutation(api.mutation("x.bookings.markNoShow"));
    },
    /** A coach or staff: tick everyone still booked on a class. */
    useMarkAll() {
      return useMutation(api.mutation("x.bookings.markAll"));
    },
    /** A coach or staff: the faces of the people on a list, the first 50 (none asked, none read). */
    useFaces(people: readonly string[]) {
      return useQuery({
        ...api.query("photo.profile.get", { people: people.slice(0, 50) }),
        enabled: people.length > 0,
      });
    },
    /** A coach or staff: let in someone whose place was given away, when there is one. */
    useLetBackIn() {
      return useMutation(api.mutation("x.bookings.letBackIn"));
    },
    /** A coach or staff: put people into a group or a lane, for this class only. */
    useSetGroup() {
      return useMutation(api.mutation("x.bookings.setGroup"));
    },
    /** Staff: the classes with too few people that wait for somebody to decide. */
    useSmallClasses() {
      return useQuery(api.query("x.bookings.smallClasses", {}));
    },
    /** A person on the staff: run a class however few are booked, or not after all. */
    useKeepClass() {
      return useMutation(api.mutation("x.bookings.keepClass"));
    },
    /** Staff: put another person on a class, this once or every week. */
    useClassCoachAdd() {
      return useMutation(api.mutation("x.bookings.classCoachAdd"));
    },
    /** Staff: take them off it again. Nobody booked loses a place. */
    useClassCoachRemove() {
      return useMutation(api.mutation("x.bookings.classCoachRemove"));
    },
    /** Staff: the next class each of these people is booked into. */
    useNextClasses(personIds: string[]) {
      return useQuery({
        ...api.query("x.bookings.nextClasses", { personIds }),
        enabled: personIds.length > 0,
      });
    },
    /** Staff: who has a plan and has not been in for as long as the business set. */
    useStoppedComing() {
      return useQuery(api.query("x.bookings.stoppedComing", {}));
    },
    /** Staff: they have been spoken to; nothing more is said until they come and stop again. */
    useStoppedDone() {
      return useMutation(api.mutation("x.bookings.stoppedDone"));
    },
    /** Staff: move a booking to another class with its use (refused whole when it cannot). */
    useMove() {
      return useMutation(api.mutation("x.bookings.move"));
    },
    /** Staff: offer a free place to one person on a waitlist. */
    useOfferPlace() {
      return useMutation(api.mutation("x.bookings.offerPlace"));
    },
    /** Staff: put one person first on a waitlist. */
    useMoveUp() {
      return useMutation(api.mutation("x.bookings.moveUpWaitlist"));
    },
    /** A person on the staff: cancel a class and its bookings (an AI's call waits for one). */
    useCancelClass() {
      return useMutation(api.mutation("x.bookings.cancelClass"));
    },
    /** Staff: the coaches who take classes now. */
    useCoaches() {
      return useQuery(
        api.query("record.list", {
          object: "bookings.staffmember",
          filter: { field: "active", op: "eq", value: true },
          sort: { field: "name", direction: "asc" },
          limit: 200,
        }),
      );
    },
    /** Staff: change one dated class (its coach), `{ object: "bookings.class", id, values }`. */
    useChangeClass() {
      return useMutation(api.mutation("record.update"));
    },
    /** The business's locations, to pick one of; with one, there is nothing to pick. */
    useLocations() {
      return useQuery(api.query("location.shown", {}));
    },
    /** Staff: Bookings' settings, as Class settings shows them. */
    useSettings() {
      return useQuery(api.query("extensionSettings.list", { extension: "bookings" }));
    },
    /** Staff who may: change settings, `{ extension: "bookings", values }`. */
    useSaveSettings() {
      return useMutation(api.mutation("extensionSettings.update"));
    },
    /** Staff: every location, the main one first. */
    useLocationList() {
      return useQuery(api.query("location.list", {}));
    },
    /**
     * Staff: what differs at a location, of Bookings' settings or of one record; left out, of
     * everything there is.
     */
    useValuesAt(of?: ValuesOf) {
      return useQuery(api.query("location.values.list", of ? { of } : {}));
    },
    /** Staff who may: one location's own value; null goes back to the usual one. */
    useSaveValueAt() {
      return useMutation(api.mutation("location.values.set"));
    },
    /** Staff: the plans on sale, with their own booking windows; an error without Memberships. */
    usePlans() {
      return useQuery(api.query("record.list", onSale("memberships.plan")));
    },
    /** Staff: the pass types on sale, with their own booking windows. */
    usePassTypes() {
      return useQuery(api.query("record.list", onSale("memberships.passtype")));
    },
    /** Staff: one class type, to show the rules on a class of the business's own. */
    useFirstClassType() {
      return useQuery(
        api.query("record.list", {
          object: "bookings.classtype",
          sort: { field: "name", direction: "asc" },
          limit: 1,
        }),
      );
    },
    /** Staff: every class type, by name. */
    useClassTypes() {
      return useQuery(
        api.query("record.list", {
          object: "bookings.classtype",
          sort: { field: "name", direction: "asc" },
          limit: 200,
        }),
      );
    },
    /** Staff: the terms not over on a day, soonest first. */
    useTerms(today: string) {
      return useQuery(
        api.query("record.list", {
          object: "bookings.term",
          filter: { field: "until", op: "gte", value: today },
          sort: { field: "from", direction: "asc" },
          limit: 20,
        }),
      );
    },
    /** The make-up classes the member and their children still have to use. */
    useMakeUps() {
      return useQuery(api.query("x.bookings.makeUps", {}));
    },
    /** What pays for a class, for them to change; not read until it is given (null). */
    usePayWith(input: In<"x.bookings.payWith"> | null) {
      return useQuery({
        ...api.query("x.bookings.payWith", input ?? { classId: "none" }),
        enabled: input !== null,
      });
    },
    /** The classes that take one of their make-ups; not read until it is given (null). */
    useMakeUpClasses(input: In<"x.bookings.makeUpClasses"> | null) {
      return useQuery({
        ...api.query("x.bookings.makeUpClasses", input ?? { makeUpId: "none" }),
        enabled: input !== null,
      });
    },
    /** Staff: one person's make-ups still to use, and the class types one can be given for. */
    useMakeUpsFor(personId: string) {
      return useQuery(api.query("x.bookings.makeUpsFor", { personId }));
    },
    /** Staff: give a person a make-up by hand, with the reason. */
    useMakeUpGive() {
      return useMutation(api.mutation("x.bookings.makeUpGive"));
    },
    /** Staff: take a make-up off a person, with the reason. */
    useMakeUpTakeOff() {
      return useMutation(api.mutation("x.bookings.makeUpTakeOff"));
    },
    /** Staff: one class type, for the rules it has of its own. */
    useClassType(id: string) {
      return useQuery(api.query("record.get", { object: "bookings.classtype", id }));
    },
    /** Staff who may: change a class type's, a plan's or a pass type's rules. */
    useSaveRecord() {
      return useMutation(api.mutation("record.update"));
    },
    /** The currency prices are in. */
    useCurrency() {
      return useQuery(api.query("settings.get", {}));
    },
    /** Staff: every stream with the classes in it and their weekly times (stage 102). */
    useStreams(location?: string) {
      return useQuery(api.query("x.bookings.streams", location ? { location } : {}));
    },
    /** Staff: add a class in a stream, a weekly class for each of its times; all or none. */
    useAddClass() {
      return useMutation(api.mutation("x.bookings.classAdd"));
    },
    /** Staff: add one class outside the weekly timetable, on its own date. */
    useAddOneOff() {
      return useMutation(api.mutation("x.bookings.classOnce"));
    },
    /** Staff: add one of the business's own words, `{ object: "bookings.label", values }`. */
    useAddLabel() {
      return useMutation(api.mutation("record.create"));
    },
    /**
     * Staff: change when a class is on, from a date. It answers `confirm` with what would move and
     * be cancelled when people are booked; call again with that count.
     */
    useChangeTimes() {
      return useMutation(api.mutation("x.bookings.classTimes"));
    },
    /**
     * Staff: move one class, or its weekly class from its date, to another day or time, or change
     * its length. It answers `confirm` when people are booked; call again with that count.
     */
    useMoveClass() {
      return useMutation(api.mutation("x.bookings.classMove"));
    },
    /** Closes the gym for a day or more: asks first when booked classes would be cancelled. */
    useCloseGym() {
      return useMutation(api.mutation("x.bookings.closeGym"));
    },
    /** Opens the gym again on days it was closed. */
    useOpenGym() {
      return useMutation(api.mutation("x.bookings.openGym"));
    },
    /** Staff: make a stream, `{ object: "bookings.stream", values }`. */
    useAddStream() {
      return useMutation(api.mutation("record.create"));
    },
    /** Staff: remove a stream, `{ object: "bookings.stream", id }`; its classes stay on. */
    useRemoveStream() {
      return useMutation(api.mutation("record.delete"));
    },
    /** The member's date of birth, or a child's (`personId`), where the host asked for it. */
    useGiveBirthDate() {
      return useMutation({ ...api.mutation("me.birthDate.set"), gcTime: 0 });
    },
    /** A parent or guardian signs first (ADR 2232): a parent here, or a child asks theirs. */
    ...signingHooks(react, api),
    /** Staff: someone's date of birth, added where they had none. */
    useAddBirthDate() {
      return useMutation({ ...api.mutation("person.birthDate.set"), gcTime: 0 });
    },
    /** Staff: how old each of these people is today; null for one with no date of birth. */
    useAges(personIds: string[]) {
      return useQuery({
        ...api.query("person.ages", { personIds }),
        enabled: personIds.length > 0,
      });
    },
    /**
     * The signed-in member's check-in code (and a code for each child linked to them), read again
     * when the screen asks (at `refreshAt`). Not kept in the cache once the screen is gone: it
     * lets anyone holding it in.
     */
    useMyCode() {
      const call = api.mutation("me.code");
      return useQuery({
        queryKey: [...call.mutationKey, "read"],
        queryFn: () => call.mutationFn({}),
        gcTime: 0,
      });
    },
    /** Chooses the member's 4-digit PIN for the tablet at the door; the host refuses a common one. */
    useSetPin() {
      return useMutation({ ...api.mutation("me.pin.set"), gcTime: 0 });
    },
    /** Whether somebody needs an adult with them in a class, and who can come (null: not asked). */
    useWithAdult(input: In<"x.bookings.withAdult"> | null) {
      return useQuery({
        ...api.query("x.bookings.withAdult", input ?? { classId: "none" }),
        enabled: input !== null,
      });
    },
    /** Changes which adult comes with a child on a booking made already. */
    useSetAdult() {
      return useMutation(api.mutation("x.bookings.setAdult"));
    },
    /** What the member, and the children they act for, have booked every week, with its weeks. */
    useRepeats(input: In<"x.bookings.repeats"> = {}) {
      return useQuery(api.query("x.bookings.repeats", input));
    },
    /** What a class offers beyond booking it once: every week, the next dates (null: not asked). */
    useRepeatFor(input: In<"x.bookings.repeatFor"> | null) {
      return useQuery({
        ...api.query("x.bookings.repeatFor", input ?? { classId: "none" }),
        enabled: input !== null,
      });
    },
    /** Books a class every week, from the one named on. */
    useRepeatSet() {
      return useMutation(api.mutation("x.bookings.repeatSet"));
    },
    /** Books several dates of a class in one go; each answers for itself. */
    useBookDates() {
      return useMutation(api.mutation("x.bookings.bookDates"));
    },
    /** Leaves one week out of a weekly booking, or (skip false) puts it back. */
    useRepeatSkip() {
      return useMutation(api.mutation("x.bookings.repeatSkip"));
    },
    /** Stops a weekly booking, keeping what is booked already or not. */
    useRepeatStop() {
      return useMutation(api.mutation("x.bookings.repeatStop"));
    },
    /** Goes on at the time the business moved the class to. */
    useRepeatFollow() {
      return useMutation(api.mutation("x.bookings.repeatFollow"));
    },
    /** The other times a booking can be changed to; not read until it is given (null). */
    useChangeOptions(input: In<"x.bookings.changeOptions"> | null) {
      return useQuery({
        ...api.query("x.bookings.changeOptions", input ?? { bookingId: "none" }),
        enabled: input !== null,
      });
    },
    /** Changes a booking to another time of the same class, in one step. */
    useChange() {
      return useMutation(api.mutation("x.bookings.change"));
    },
    /** Staff: who has a class every week, or (with personId) what one person has (null: nobody). */
    useRepeatsFor(input: In<"x.bookings.repeatsFor"> | null) {
      return useQuery({
        ...api.query("x.bookings.repeatsFor", input ?? {}),
        enabled: input !== null,
      });
    },
    /** Staff: book a class every week for someone. */
    useRepeatSetFor() {
      return useMutation(api.mutation("x.bookings.repeatSetFor"));
    },
    /** Staff: stop someone's weekly booking. */
    useRepeatStopFor() {
      return useMutation(api.mutation("x.bookings.repeatStopFor"));
    },
    /** The one to ones a customer can book themselves, with their lengths and prices. */
    useOneToOnes(location?: string | null) {
      return useQuery(api.query("x.bookings.oneToOnes", location ? { location } : {}));
    },
    /** One's free times for the next 28 days, by day; not read until it is given (null). */
    useOneToOneTimes(input: In<"x.bookings.oneToOneTimes"> | null) {
      return useQuery({
        ...api.query("x.bookings.oneToOneTimes", input ?? { serviceId: "none" }),
        enabled: input !== null,
      });
    },
    /** What pays for one at a time, and until when it is free to cancel (null: not yet asked). */
    useOneToOneCheck(input: In<"x.bookings.oneToOneCheck"> | null) {
      return useQuery({
        ...api.query("x.bookings.oneToOneCheck", input ?? { serviceId: "none", startsAt: "" }),
        enabled: input !== null,
        // Read afresh each time: a session spent since would be shown as still there.
        gcTime: 0,
      });
    },
    /** Books one; the host answers booked, or why not with the times left that day. */
    useBookOneToOne() {
      return useMutation(api.mutation("x.bookings.bookOneToOne"));
    },
    /** The member's own one to ones, or (with personId) a child's linked to them. */
    useMyOneToOnes(input: In<"x.bookings.myOneToOnes"> = {}) {
      return useQuery(api.query("x.bookings.myOneToOnes", input));
    },
    /** Cancels one of their own: first a preview of what it costs, then with `confirm`. */
    useCancelOneToOne() {
      return useMutation(api.mutation("x.bookings.cancelOneToOne"));
    },
    /** Moves one of their own to another free time. */
    useMoveOneToOne() {
      return useMutation(api.mutation("x.bookings.moveOneToOne"));
    },
    /** A coach: their own one to ones on one day (today). */
    useCoachOneToOnes(input: In<"x.bookings.coachOneToOnes"> = {}) {
      return useQuery(api.query("x.bookings.coachOneToOnes", input));
    },
    /** A coach: one of their own, with what pays for it. */
    useCoachOneToOne(input: In<"x.bookings.coachOneToOne">) {
      return useQuery(api.query("x.bookings.coachOneToOne", input));
    },
    /** A coach: marks one of their own done or not come. */
    useCoachMark() {
      return useMutation(api.mutation("x.bookings.coachMark"));
    },
    /** A coach: when they are free for the same client's next one (null: not yet asked). */
    useCoachTimes(input: In<"x.bookings.coachTimes"> | null) {
      return useQuery({
        ...api.query("x.bookings.coachTimes", input ?? { appointmentId: "none" }),
        enabled: input !== null,
      });
    },
    /** A coach: books the same client's next one. */
    useCoachBookNext() {
      return useMutation(api.mutation("x.bookings.coachBookNext"));
    },
    /** Staff: everything the One to ones set-up screen shows. */
    useOneToOneSetup() {
      return useQuery(api.query("x.bookings.oneToOneSetup", {}));
    },
    /** A person on the staff: saves a one to one, or makes a new one. */
    useOneToOneSave() {
      return useMutation(api.mutation("x.bookings.oneToOneSave"));
    },
    /** The times kept every week for the member and their children. */
    useMyWeeklyTimes() {
      return useQuery(api.query("x.bookings.myWeeklyTimes", {}));
    },
    /** Stops one of them. What is booked stays booked. */
    useStopWeeklyTime() {
      return useMutation(api.mutation("x.bookings.stopWeeklyTime"));
    },
    /** A coach: the times they keep every week, and for whom. */
    useCoachWeeklyTimes() {
      return useQuery(api.query("x.bookings.coachWeeklyTimes", {}));
    },
    /** A coach: keeps a client the same time every week. */
    useCoachHoldWeekly() {
      return useMutation(api.mutation("x.bookings.coachHoldWeekly"));
    },
    /** A coach: stops one of their own. */
    useCoachStopWeekly() {
      return useMutation(api.mutation("x.bookings.coachStopWeekly"));
    },
    /** Staff: the times kept every week for a client, or by a coach. */
    useWeeklyTimesFor(input: In<"x.bookings.weeklyTimesFor">) {
      return useQuery(api.query("x.bookings.weeklyTimesFor", input));
    },
    /** Staff: stops any of them. */
    useWeeklyTimeStop() {
      return useMutation(api.mutation("x.bookings.weeklyTimeStop"));
    },
    /** Staff: who is away while people are booked with them. */
    useCoverNeeded() {
      return useQuery(api.query("x.bookings.coverNeeded", {}));
    },
    /** Staff: what is booked with somebody between two days, and who is free for each (null: not yet). */
    useCoverBookings(input: In<"x.bookings.coverBookings"> | null) {
      return useQuery({
        ...api.query(
          "x.bookings.coverBookings",
          input ?? { staffMemberId: "none", from: "", to: "" },
        ),
        enabled: input !== null,
        // Read afresh each time: who is free changes with every booking.
        gcTime: 0,
      });
    },
    /** Staff: hands bookings over, or asks their people to pick another time. */
    useCoverSave() {
      return useMutation(api.mutation("x.bookings.coverSave"));
    },
    /** Who the coach of the member and of each child is, what they asked, and their next reviews. */
    useMyCoach() {
      return useQuery(api.query("x.bookings.myCoach", {}));
    },
    /** Asks for a different coach, or for one of their own. */
    useAskAboutCoach() {
      return useMutation(api.mutation("x.bookings.askAboutCoach"));
    },
    /** Takes back what they asked, before it is answered. */
    useTakeBackCoachAsk() {
      return useMutation(api.mutation("x.bookings.takeBackCoachAsk"));
    },
    /** Staff: what people asked about their coach, still to answer. */
    useCoachAsks() {
      return useQuery(api.query("x.bookings.coachAsks", {}));
    },
    /** Staff: yes or no to one of those. */
    useAnswerCoachAsk() {
      return useMutation(api.mutation("x.bookings.answerCoachAsk"));
    },
    /** Staff: who somebody's coach is, and who could be. */
    usePersonCoach(input: In<"x.bookings.personCoach">) {
      return useQuery(api.query("x.bookings.personCoach", input));
    },
    /** Staff: says who somebody's coach is. */
    usePersonCoachSave() {
      return useMutation(api.mutation("x.bookings.personCoachSave"));
    },
    /** A coach: who is due a regular review with them. */
    useCoachReviews() {
      return useQuery(api.query("x.bookings.coachReviews", {}));
    },
    /** The coaches with a page members can open; none when the business shows no such pages. */
    useCoachList() {
      return useQuery(api.query("x.bookings.coaches", {}));
    },
    /** One coach's page: their words, certificates by name, classes and one to ones. */
    useCoachPage(staffMemberId: string) {
      return useQuery(api.query("x.bookings.coachPage", { staffMemberId }));
    },
    /** A coach: their own page, and words of theirs waiting to be checked. */
    useMyCoachPage() {
      return useQuery(api.query("x.bookings.myCoachPage", {}));
    },
    /** A coach: changes what their page says about them. */
    useSaveMyCoachPage() {
      return useMutation(api.mutation("x.bookings.myCoachPageSave"));
    },
    /** Staff: one coach's page, with words waiting to be checked. */
    useCoachWords(staffMemberId: string) {
      return useQuery(api.query("x.bookings.coachWords", { staffMemberId }));
    },
    /** Staff: shows a coach's new words to members, or keeps the page as it is. */
    useCheckCoachWords() {
      return useMutation(api.mutation("x.bookings.coachWordsCheck"));
    },
    /** What a class or a one to one needs, before it is booked or once it is (null: nothing open). */
    useWhatToBring(input: BringOf | null) {
      return useQuery({
        ...api.query("x.bookings.whatToBring", input ?? { classId: "none" }),
        enabled: input !== null,
      });
    },
    /** The business's house rules, as its customers read them. */
    useHouseRules() {
      return useQuery(api.query("x.bookings.houseRules", {}));
    },
    /** How somebody has the things a booking needs: their own booking, or anyone's for staff. */
    useChangeGear() {
      return useMutation(api.mutation("x.bookings.changeGear"));
    },
    /** The desk: takes the money for a booking's gear, or puts that right. */
    useGearPaid() {
      return useMutation(api.mutation("x.bookings.gearPaid"));
    },
    /** Staff: everything the House rules and gear screen shows. */
    useBringSetup() {
      return useQuery(api.query("x.bookings.bringSetup", {}));
    },
    /** Staff: saves house rules, new and changed. */
    useHouseRulesSave() {
      return useMutation(api.mutation("x.bookings.houseRulesSave"));
    },
    /** A person on the staff: saves a thing people need, or a new one. */
    useGearSave() {
      return useMutation(api.mutation("x.bookings.gearSave"));
    },
    /** Staff: what a class type, a one to one or a room needs, and what is good to know. */
    useBringSave() {
      return useMutation(api.mutation("x.bookings.bringSave"));
    },
    /** Staff: removes a house rule or a thing people need. */
    useBringRemove() {
      return useMutation(api.mutation("x.bookings.bringRemove"));
    },
    /** The rooms a customer can book themselves, each with when it is next free. */
    useRooms() {
      return useQuery(api.query("x.bookings.rooms", {}));
    },
    /** A room's free times for the next 28 days, by day; not read until it is given (null). */
    useRoomTimes(input: In<"x.bookings.roomTimes"> | null) {
      return useQuery({
        ...api.query("x.bookings.roomTimes", input ?? { roomId: "none" }),
        enabled: input !== null,
      });
    },
    /** What pays for a room at a time, and until when it can be changed (null: not yet asked). */
    useRoomCheck(input: In<"x.bookings.roomCheck"> | null) {
      return useQuery({
        ...api.query("x.bookings.roomCheck", input ?? { roomId: "none", startsAt: "" }),
        enabled: input !== null,
        // Read afresh each time: a booking spent since would be shown as still there.
        gcTime: 0,
      });
    },
    /** Books one; the host answers booked, or why not with the times left that day. */
    useBookRoom() {
      return useMutation(api.mutation("x.bookings.bookRoom"));
    },
    /** The member's own room bookings, or (with personId) a child's linked to them. */
    useMyRooms(input: In<"x.bookings.myRooms"> = {}) {
      return useQuery(api.query("x.bookings.myRooms", input));
    },
    /** Cancels one of their own, while it can be. */
    useCancelRoom() {
      return useMutation(api.mutation("x.bookings.cancelRoom"));
    },
    /** Moves one of their own to another free time, while it can be. */
    useMoveRoom() {
      return useMutation(api.mutation("x.bookings.moveRoom"));
    },
    /** Staff: what is in each room, or one, on a day. */
    useRoomDay(input: In<"x.bookings.roomDay">) {
      return useQuery(api.query("x.bookings.roomDay", input));
    },
    /** Staff: a room's free times for somebody (null: not yet asked). */
    useRoomSlots(input: In<"x.bookings.roomSlots"> | null) {
      return useQuery({
        ...api.query("x.bookings.roomSlots", input ?? { roomId: "none" }),
        enabled: input !== null,
      });
    },
    /** Staff: books somebody in. It answers `ask` with what that passes; again with `sure`. */
    useRoomFor() {
      return useMutation(api.mutation("x.bookings.roomFor"));
    },
    /** Staff: moves a booking. It answers `ask` as booking does. */
    useRoomMoveFor() {
      return useMutation(api.mutation("x.bookings.roomMoveFor"));
    },
    /** Staff: cancels a booking; the one who booked it is told. */
    useRoomCancelFor() {
      return useMutation(api.mutation("x.bookings.roomCancelFor"));
    },
    /** Staff: marks a booking paid at the desk, or not. */
    useRoomPaid() {
      return useMutation(api.mutation("x.bookings.roomPaid"));
    },
    /** Staff: keeps a room for something else; it answers `affected` with who is booked then. */
    useRoomBlock() {
      return useMutation(api.mutation("x.bookings.roomBlock"));
    },
    /** Staff: opens a time kept for something else again. */
    useRoomUnblock() {
      return useMutation(api.mutation("x.bookings.roomUnblock"));
    },
    /** Staff: every room as its set-up screen shows it. */
    useRoomSetup() {
      return useQuery(api.query("x.bookings.roomSetup", {}));
    },
    /** A person on the staff: saves a room, or makes a new one. */
    useRoomSave() {
      return useMutation(api.mutation("x.bookings.roomSave"));
    },
    /** Each room's own weekly hours, where it has any (stage 145). */
    useRoomHours() {
      return useQuery(api.query("openingHours.get", {}));
    },
    /** Set a room's own weekly hours: whoever may change the settings. */
    useRoomHoursSave() {
      return useMutation(api.mutation("openingHours.set"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<BookingsHooks, "useBook">`. */
export type BookingsHooks = ReturnType<typeof allBookingsHooks>;
