// A gym's phone app for its members: the five tabs a member gets on the shared app shell
// (native-app): Home, Book, Calendar, Training and Account (ADR 2010, the owner's drawings in
// .kim/mockups/gym/five-tabs/; its screens under the tabs follow
// .kim/mockups/gym/members-app-two-themes/the-members-app.html). The app signs the member in,
// makes the hooks, joins the packs and starts the shell:
//
//   const tabs = useMemo(() => memberTabs({ training: <TrainingTab … />, bookings, … }), […]);
//   <AppShell session={session} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} />
//
// A pack's block imports no other pack's, so the app passes in what other packs put on a tab:
//   home           cards and sections under the next booking (the Content pack's news)
//   book           what can be booked beside classes (one to ones, rooms), up to two
//   calendar       the Calendar tab's screen, in place of the member's bookings
//   training       the Training tab's screen (the Programs pack's `TrainingTab`)
//   chats          the way to Chats across from Home's title, and the screen it opens
//   trainingParts  cards and sections under the training (a member's levels)
//
// What must be agreed to before a booking is agreed to on the way to it, from "Book class"
// (agreed mock-ups: .kim/mockups/gym/agree-before-booking/).
import type { PayInApp } from "@composable-os/client";
import { type BookingsHooks, myMissLines } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { CalendarDays, CirclePlus, House, UserRound, Zap } from "lucide-react-native";
import { type ComponentProps, type ReactNode, useState } from "react";
import { MyCodeScreen } from "../bookings-native-check-in/my-code-view.tsx";
import { CheckInPinScreen } from "../bookings-native-check-in/pin-view.tsx";
import type { QrCode } from "../bookings-native-parts/check-in-code.tsx";
import { BookingsScreen } from "../bookings-native-timetable/bookings-screen.tsx";
import { TimetableScreen } from "../bookings-native-timetable/timetable-screen.tsx";
import { type AccountRow, AccountScreen } from "../native-account/account-screen.tsx";
import type { AppTab, AppTabContext } from "../native-app/app-shell.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPart } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { GetInButton } from "../native-get-in/get-in-button.tsx";
import {
  type AppLocations,
  AtLocation,
  IfMoreThanOne,
  PickedLocation,
} from "../native-locations/at-location.tsx";
import { HomeLocationScreen } from "../native-locations/home-location-screen.tsx";
import { OpeningHoursScreen } from "../native-opening-hours/opening-hours-screen.tsx";
import { type BookPart, BookTab } from "./book-tab.tsx";
import { HomeScreen } from "./home-screen.tsx";
import { type HouseRulesHooks, HouseRulesScreen } from "./house-rules-screen.tsx";

export type { BookPart } from "./book-tab.tsx";

type AccountProps = ComponentProps<typeof AccountScreen>;
type CheckInHooks = ComponentProps<typeof MyCodeScreen>["bookings"] &
  ComponentProps<typeof CheckInPinScreen>["bookings"];
type MissHooks = Pick<BookingsHooks, "useMyMisses">;

export type MemberTab = "home" | "book" | "calendar" | "training" | "account";

/** What a tab's screen is handed: where it is opened at, and the ways on from it. */
export type MemberTabContext = AppTabContext<MemberTab>;

/** Chats, from the pack that has them: opened from Home's title, or by an alert (`at`). */
export interface ChatsPart {
  /** Across from Home's title: how many messages are new. */
  button: (onPress: () => void) => ReactNode;
  /** The list, or the chat `at` names, over Home. It draws its own `Screen` and way back. */
  screen: (context: { at?: string | undefined; back: string; onBack: () => void }) => ReactNode;
}

/** Home opened at the list of chats. */
const CHATS = "chats";

/** The packs' sections of the account which are tabs here: Calendar and Training. */
const ARE_TABS = new Set(["bookings.mine", "bookings.bookings", "programs.training"]);

const TABS: readonly string[] = ["home", "book", "calendar", "training", "account"];

/** The key of the one to ones part of Book (`oneToOnesPart`), where a skill can be earned. */
const ONE_TO_ONES = "one-to-ones";

/** Whether a part names one of the app's own tabs. */
const isMemberTab = (tab: string): tab is MemberTab => TABS.includes(tab);

export function memberTabs({
  home = [],
  book = [],
  calendar,
  chats,
  training,
  trainingParts = [],
  bookings,
  coaches,
  Qr,
  storage,
  photos,
  hours,
  locations,
  door,
  where,
  pay,
  guests,
  sections = [],
  rows = [],
  ...account
}: {
  /** Under the next booking on Home, in this order: the news, posts, a challenge. */
  home?: readonly TabPart[];
  /** What a member can book beside classes, in this order: one to ones, rooms. */
  book?: readonly [BookPart?, BookPart?];
  /**
   * The Calendar tab's screen, in place of the member's own bookings. It draws its own `Screen`,
   * opens the booking `at` names, and goes to Book with `open("book")`.
   */
  calendar?: (context: MemberTabContext & { bookLabel: string }) => ReactNode;
  /** The Community pack's `chatsPart`. Without it Home has no way to Chats. */
  chats?: ChatsPart;
  /** The Training tab's screen, which draws its own `Screen`: the Programs pack's `TrainingTab`. */
  training: ReactNode;
  /** Under the training, where its screen has `TabParts`: the member's levels. */
  trainingParts?: readonly TabPart[];
  bookings: ComponentProps<typeof TimetableScreen>["bookings"] &
    ComponentProps<typeof BookingsScreen>["bookings"] &
    ComponentProps<typeof HomeScreen>["bookings"] &
    CheckInHooks &
    HouseRulesHooks &
    MissHooks;
  /** The coaches' own pages (`useCoachPages`), opened from a class. */
  coaches?: ComponentProps<typeof TimetableScreen>["coaches"];
  /** Draws a QR code. With it, Account has the member's check-in code. */
  Qr?: QrCode;
  /** Keeps what they filter classes by on this phone. Without it the filter lasts while the app is open. */
  storage?: ComponentProps<typeof TimetableScreen>["storage"];
  /** `createPhotosHooks`. With it, a class shows the pictures of who is going, not only initials. */
  photos?: ComponentProps<typeof TimetableScreen>["photos"];
  /** `createOpeningHoursHooks`. With it, Account has when the gym is open and staffed. */
  hours?: ComponentProps<typeof OpeningHoursScreen>["hours"];
  /**
   * `createLocationHooks`, and `keptLocation` with the phone's store. With it and `hours`, a gym
   * with more than one location shows which one Home and Book are about, and Account has the
   * member's own. A gym with one shows nothing of it.
   */
  locations?: Omit<AppLocations, "hours">;
  /** `createDoorHooks`. With it, every tab has Get in while the gym lets people in by the app. */
  door?: ComponentProps<typeof GetInButton>["door"];
  /** Asks the phone where it is, for doors that open by themselves. Without it they need a card or a code. */
  where?: ComponentProps<typeof GetInButton>["where"];
  /** Paying by card in the app for a class nothing they hold covers (stage 171). */
  pay?: PayInApp;
  /**
   * `createGuestsHooks`. With it, a member whose plan lets them can bring somebody to a class or a
   * visit, and Account has Bring a friend (stage 181).
   */
  guests?: AccountProps["guests"];
} & Omit<AccountProps, "title" | "onBook" | "onSignOut" | "childAgreed">): readonly [
  AppTab<MemberTab>,
  ...AppTab<MemberTab>[],
] {
  const checkIn: AccountRow[] = Qr
    ? [
        {
          key: "check-in",
          label: t("gym.app.checkInCode"),
          render: ({ onBack }) => <CheckIn bookings={bookings} Qr={Qr} onBack={onBack} />,
        },
      ]
    : [];
  const places: AppLocations | null = locations && hours ? { ...locations, hours } : null;
  /** What a tab draws, once with the location it is about. */
  const at = (from: string, render: (location: string | null) => ReactNode) =>
    places ? (
      <AtLocation app={places} from={from}>
        {render}
      </AtLocation>
    ) : (
      render(null)
    );
  const ownLocation = (app: AppLocations): AccountRow => ({
    key: "location",
    label: t("gym.app.yourLocation"),
    render: ({ onBack }) => <HomeLocationScreen locations={app.locations} onBack={onBack} />,
  });
  const opening: AccountRow[] = hours
    ? [
        {
          key: "opening-hours",
          label: t("gym.app.openingHours"),
          render: ({ onBack }) => <OpeningHoursScreen hours={hours} onBack={onBack} />,
        },
      ]
    : [];
  const bookLabel = t(
    book.some((part) => part?.key === "rooms")
      ? "gym.app.home.bookAClassOrRoom"
      : "gym.app.home.bookAClass",
  );
  const tabs: readonly [AppTab<MemberTab>, ...AppTab<MemberTab>[]] = [
    {
      key: "home",
      label: t("gym.app.tab.home"),
      icon: House,
      ownScreen: true,
      parts: home,
      render: ({ open, show, at: opened }) =>
        chats && opened
          ? chats.screen({ at: opened, back: t("gym.app.titleHome"), onBack: () => open("home") })
          : at(t("gym.app.titleHome"), () => (
              <HomeScreen
                bookings={bookings}
                show={show}
                onOpenBooking={(id) => open("calendar", id)}
                onBook={() => open("book")}
                bookLabel={bookLabel}
              />
            )),
      ...(chats
        ? {
            headerRight: ({ open, at: opened }: MemberTabContext) =>
              opened ? null : chats.button(() => open("home", CHATS)),
          }
        : {}),
    },
    {
      key: "book",
      label: t("gym.app.tab.book"),
      icon: CirclePlus,
      ownScreen: true,
      render: ({ at: part, show, open }) =>
        at(t("gym.app.titleBook"), (location) => (
          <BookTab
            at={part}
            context={{
              from: t("gym.app.titleBook"),
              location,
              show,
              open: (tab, id) => {
                if (isMemberTab(tab)) open(tab, id);
              },
            }}
            parts={[
              {
                key: "classes",
                label: t("gym.app.titleClasses"),
                render: ({ from, open: toPart }) => (
                  <TimetableScreen
                    key={location}
                    title={from}
                    location={location}
                    openAt={part}
                    bookings={bookings}
                    agreements={account.agreements}
                    storage={storage}
                    coaches={coaches}
                    pay={pay}
                    photos={photos}
                    guests={guests}
                    onOneToOne={
                      book.some((part) => part?.key === ONE_TO_ONES)
                        ? () => toPart("book", ONE_TO_ONES)
                        : undefined
                    }
                  />
                ),
              },
              ...book,
            ]}
          />
        )),
    },
    {
      key: "calendar",
      label: t("gym.app.tab.calendar"),
      icon: CalendarDays,
      ownScreen: true,
      render: (context) =>
        calendar ? (
          calendar({ ...context, bookLabel })
        ) : (
          <BookingsScreen
            title={t("gym.app.titleCalendar")}
            bookings={bookings}
            openAt={context.at}
            pay={pay}
            photos={photos}
            guests={guests}
            seeClasses={{ label: bookLabel, onPress: () => context.open("book") }}
          />
        ),
    },
    {
      key: "training",
      label: t("gym.app.tab.training"),
      icon: Zap,
      ownScreen: true,
      parts: trainingParts,
      render: () => training,
    },
    {
      key: "account",
      label: t("gym.app.tab.account"),
      icon: UserRound,
      ownScreen: true,
      render: ({ signOut, open, at }) => {
        const screen = (own: AccountRow[]) => (
          <Account
            {...account}
            at={at}
            guests={guests}
            onBook={{ label: bookLabel, onPress: () => open("book") }}
            bookings={bookings}
            title={t("gym.app.titleAccount")}
            sections={sections.filter((s) => !ARE_TABS.has(s.key))}
            before={[...checkIn, ...own, ...opening]}
            rows={rows}
            childAgreed={(name) => t("gym.app.agree.childDone", { name })}
            onSignOut={signOut}
            // The account is gone and its tokens with it: the shell goes back to signing in.
            onDeleted={() => {
              account.onDeleted();
              void signOut().catch(() => undefined);
            }}
          />
        );
        if (!places) return screen([]);
        return (
          <IfMoreThanOne app={places}>
            {(more) => screen(more ? [ownLocation(places)] : [])}
          </IfMoreThanOne>
        );
      },
    },
  ];
  if (!door) return tabs;
  // Across from every tab's title. The host says whether there is a button.
  const withGetIn = (tab: AppTab<MemberTab>): AppTab<MemberTab> => ({
    ...tab,
    headerRight: (context) => {
      const { show, open } = context;
      const own = tab.headerRight?.(context);
      const button = (location: string | null) => (
        <GetInButton
          door={door}
          location={location}
          show={show}
          back={tab.label}
          agreements={account.agreements}
          birthDate={bookings}
          {...(hours ? { hours } : {})}
          {...(where ? { where } : {})}
          {...(Qr
            ? { ownCode: (onBack) => <CheckIn bookings={bookings} Qr={Qr} onBack={onBack} /> }
            : {})}
          steps={{
            pay: () => open("account"),
            book: () => open("book"),
            plans: () => open("account"),
          }}
        />
      );
      // The door of the location the app is about: the one picked on Home or Book.
      const getIn = places ? <PickedLocation app={places}>{button}</PickedLocation> : button(null);
      return own ? (
        <>
          {getIn}
          {own}
        </>
      ) : (
        getIn
      );
    },
  });
  const [first, ...rest] = tabs;
  return [withGetIn(first), ...rest.map(withGetIn)];
}

/** The same in full: the free ones of each kind, and how many missed lately. */
function LateCancels({ lines, onBack }: { lines: readonly string[]; onBack: () => void }) {
  return (
    <Screen>
      <BackHeader back={t("gym.door.account")} onBack={onBack} title={t("gym.app.lateCancels")} />
      {lines.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </Screen>
  );
}

/**
 * Account, with how many free late cancels are used, where the business has them (stage 164), and the
 * gym's house rules last, once it has written some.
 */
function Account({
  bookings,
  before,
  rows = [],
  ...account
}: AccountProps & { bookings: HouseRulesHooks & MissHooks; before: readonly AccountRow[] }) {
  const lines = myMissLines(bookings.useMyMisses({}).data);
  const misses: AccountRow[] = lines.length
    ? [
        {
          key: "late-cancels",
          label: t("gym.app.lateCancels"),
          detail: lines[0],
          render: ({ onBack }) => <LateCancels lines={lines} onBack={onBack} />,
        },
      ]
    : [];
  const rules: AccountRow[] = bookings.useHouseRules().data?.groups.length
    ? [
        {
          key: "house-rules",
          label: t("gym.bring.houseRules"),
          render: ({ onBack }) => <HouseRulesScreen bookings={bookings} onBack={onBack} />,
        },
      ]
    : [];
  return <AccountScreen {...account} rows={[...before, ...misses, ...rows, ...rules]} />;
}

/** The member's code to check in, and their PIN, opened from it. */
function CheckIn({
  bookings,
  Qr,
  onBack,
}: {
  bookings: CheckInHooks;
  Qr: QrCode;
  onBack: () => void;
}) {
  const [pin, setPin] = useState(false);
  return pin ? (
    <CheckInPinScreen bookings={bookings} onBack={onBack} onSet={() => setPin(false)} />
  ) : (
    <MyCodeScreen bookings={bookings} Qr={Qr} onBack={onBack} onPin={() => setPin(true)} />
  );
}
