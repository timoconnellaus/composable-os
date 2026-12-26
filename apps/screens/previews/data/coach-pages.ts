// Dummy data the coach page previews share: a gym's three coaches, one's page as a member reads it,
// and the same page as its coach and the gym see it with new words waiting.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, at, dayAfter, fakeClient, react, TIME_ZONE } from "../../src/fake.ts";
import { oneToOneAnswers } from "./one-to-ones.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];
type Page = NonNullable<Out<"x.bookings.coachPage">["page"]>;

const klass = (id: string, title: string, after: number, time: string): Page["next"][number] => ({
  id,
  title,
  startsAt: at(time, dayAfter(after)),
  timeZone: TIME_ZONE,
});

const WORDS =
  "I've coached for eight years, mostly people new to lifting. I like a small class where everyone " +
  "gets a second look at their squat.";

export const coachPage: Page = {
  id: "stf_tess",
  name: "Tess Walker",
  photo: null,
  words: WORDS,
  certificates: ["First aid", "Working with children check"],
  teaches: [
    {
      title: "Strength",
      slots: [{ weekdays: [1, 2, 3, 4, 5], time: "06:00" }],
      next: klass("cls_strength", "Strength", 1, "06:00"),
    },
    {
      title: "Junior Movers",
      slots: [{ weekdays: [6], time: "09:00" }],
      next: klass("cls_juniors", "Junior Movers", 5, "09:00"),
    },
  ],
  next: [
    klass("cls_strength", "Strength", 1, "06:00"),
    klass("cls_strength_2", "Strength", 2, "06:00"),
    klass("cls_strength_3", "Strength", 3, "06:00"),
  ],
  oneToOnes: [
    { serviceId: "svc_pt", title: "Personal training", firstAt: at("06:30", dayAfter(1)) },
  ],
};

const kept = {
  id: coachPage.id,
  name: coachPage.name,
  photo: null,
  words: WORDS,
  certificates: coachPage.certificates,
  shown: true,
};

export const coachAnswers: Answers<BookingsOperations> = {
  ...oneToOneAnswers,
  "x.bookings.coaches": {
    coaches: [
      { id: "stf_kai", name: "Kai Mercer", photo: null },
      { id: "stf_rosa", name: "Rosa Delgado", photo: null },
      { id: "stf_tess", name: "Tess Walker", photo: null },
    ],
  },
  "x.bookings.coachPage": { page: coachPage },
  "x.bookings.myCoachPage": { page: { ...kept, waiting: null }, checked: true },
  "x.bookings.myCoachPageSave": { result: "waiting" },
  "x.bookings.coachWords": {
    page: {
      ...kept,
      waiting: `${WORDS} On Saturdays I run Junior Movers with games from start to finish.`,
    },
  },
  "x.bookings.coachWordsCheck": ({ show }) => ({ result: show ? "shown" : "kept" }),
};

/** The hooks over that gym, with some answers changed. */
export const coachHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, { ...coachAnswers, ...answers }),
  );
