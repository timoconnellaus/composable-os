// The sample data of EntryPage's mock-ups: a booking opened from the member's calendar (stage 142).
import type { EntryPageProps } from "../../../../blocks/native-calendar/entry-page.tsx";

const press = () => {};
const phone = [{ label: "Add to phone calendar", onPress: press }];

const main: EntryPageProps = {
  back: "Calendar",
  onBack: press,
  title: "Junior Movers",
  when: "Sat 7 Mar, 9:00 to 9:45 am",
  facts: [
    { label: "For", value: "Leo" },
    { label: "Coach", value: "Mei Tan" },
    { label: "Where", value: "Studio 1" },
    { label: "Free to change", value: "Until 8:00 am that day" },
  ],
  rows: phone,
  actions: [{ label: "Cancel booking", destructive: true, onPress: press }],
};

export const fixture = {
  main,
  addedToPhone: { ...main, toast: "Added to your phone calendar" },
  cancelLate: {
    ...main,
    title: "Strength",
    when: "Mon 2 Mar, 6:30 to 7:30 pm",
    facts: [
      { label: "For", value: "You" },
      { label: "Coach", value: "Jonah Reyes" },
      { label: "Where", value: "Main floor" },
      { label: "Free to change", value: "No longer" },
    ],
    line: "It is now too late to cancel in time. Cancelling now keeps the class used.",
    actions: [
      { label: "Cancel booking late", destructive: true, onPress: press },
      { label: "Keep booking", quiet: true, onPress: press },
    ],
  },
  came: {
    ...main,
    title: "Strength",
    when: "Mon 16 Feb, 6:30 to 7:30 pm",
    facts: [
      { label: "For", value: "You" },
      { label: "Coach", value: "Jonah Reyes" },
      { label: "Where", value: "Main floor" },
      { label: "Booking", value: "Came" },
    ],
    rows: [],
    actions: [],
  },
} satisfies Record<string, EntryPageProps>;
