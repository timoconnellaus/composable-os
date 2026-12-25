import {
  createOpeningHoursHooks,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { memberTabs } from "../../../packs/bookings/blocks/bookings-native-member-app/member-app.tsx";
import { TrainingTab } from "../../../packs/programs/blocks/programs-native-training/training-tab.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { accountHooks, agreementsHooks, signIn } from "./data/account.ts";
import { justMe, myWeek, week } from "./data/bookings.ts";
import { hoursNow } from "./data/opening-hours.ts";
import { listRead, progress, today } from "./data/programs.ts";

// The gym's app as it opens for a member signed in: Training, with made-up sessions.
const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.today": today,
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.progress": progress,
    "my.list": listRead,
  }),
);
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.timetable": week,
    "me.family": justMe,
    "x.bookings.mine": myWeek,
  }),
);

const hours = createOpeningHoursHooks(
  react,
  fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, { "openingHours.now": hoursNow }),
);

const session = {
  signedIn: async () => true,
  requestCode: async () => true,
  signIn: async () => true,
  signOut: async () => {},
};

const tabs = memberTabs({
  training: <TrainingTab programs={programs} />,
  bookings,
  hours,
  account: accountHooks("device"),
  agreements: agreementsHooks(),
  websiteUrl: "https://www.example.com/account",
  signIn,
  endSession: async () => {},
  onDeleted: () => {},
});

export default function Preview() {
  return <AppShell session={session} onSignedOut={() => {}} tabs={tabs} />;
}
