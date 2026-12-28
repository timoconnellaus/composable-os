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
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import {
  CONTENT_HOOKS_CALL,
  type ContentOperations,
  createContentHooks,
} from "@composable-os/pack-content/client";
import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { memberTabs } from "../../../packs/bookings/blocks/bookings-native-member-app/member-app.tsx";
import { challengesCard } from "../../../packs/community/blocks/community-native-challenges/challenges-card.tsx";
import { communityPart } from "../../../packs/community/blocks/community-native-feed/feed-screen.tsx";
import { newsOpener } from "../../../packs/content/blocks/content-native-news/news-part.tsx";
import { TrainingTab } from "../../../packs/programs/blocks/programs-native-training/training-tab.tsx";
import { fakeClient, react, TIME_ZONE } from "../src/fake.ts";
import { accountHooks, agreementsHooks, signIn } from "./data/account.ts";
import { justMe, myWeek, week } from "./data/bookings.ts";
import { houseRules, reformerNeeds } from "./data/bring.ts";
import { challenges } from "./data/challenges.ts";
import { blocked, feed, groups } from "./data/community.ts";
import { pictureUrl } from "./data/content.ts";
import { makeUps } from "./data/make-ups.ts";
import { newsAnswers } from "./data/news.ts";
import { hoursNow } from "./data/opening-hours.ts";
import { ownBank, ownTraining } from "./data/own-workouts.ts";
import { photos } from "./data/photos.ts";
import { listRead, progress, today } from "./data/programs.ts";
import { resultsAnswers } from "./data/results.ts";
import { noUpdates } from "./data/updates.ts";

// The gym's app as it opens for a member signed in: Home, with their next class and the feed.
const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    ...resultsAnswers,
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "x.programs.today": today,
    "x.programs.ownTraining": ownTraining,
    "x.programs.ownBank": ownBank,
    "x.programs.updatesMine": noUpdates,
    "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
    "x.programs.progress": progress,
    "my.list": listRead,
  }),
);
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.whatToBring": reformerNeeds,
    "x.bookings.houseRules": houseRules,
    "x.bookings.timetable": week,
    "me.family": justMe,
    "x.bookings.mine": myWeek,
    "x.bookings.makeUps": makeUps,
  }),
);

const hours = createOpeningHoursHooks(
  react,
  fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, { "openingHours.now": hoursNow }),
);

const content = createContentHooks(
  react,
  fakeClient<ContentOperations>(CONTENT_HOOKS_CALL, newsAnswers),
);

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.feed": feed,
    "x.community.groups": groups,
    "x.community.blocked": blocked,
    "x.community.challenges": challenges,
  }),
);

const session = {
  signedIn: async () => true,
  requestCode: async () => true,
  signIn: async () => true,
  signOut: async () => {},
};

const tabs = memberTabs({
  home: [
    communityPart({
      community,
      photos,
      mediaUrl: pictureUrl,
      cards: [challengesCard({ community, photos, mediaUrl: pictureUrl })],
      openNews: newsOpener({
        content,
        openUrl: () => undefined,
        mediaUrl: pictureUrl,
        zone: TIME_ZONE,
      }),
      zone: TIME_ZONE,
    }),
  ],
  photos: photos.hooks,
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
