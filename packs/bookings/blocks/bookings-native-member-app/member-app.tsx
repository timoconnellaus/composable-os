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
//   trainingParts  cards and sections under the training (a member's levels)
//
// What must be agreed to before a booking is agreed to on the way to it, from "Book class"
// (agreed mock-ups: .kim/mockups/gym/agree-before-booking/).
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
import { OpeningHoursScreen } from "../native-opening-hours/opening-hours-screen.tsx";
import { type BookPart, BookTab } from "./book-tab.tsx";
import { HomeScreen } from "./home-screen.tsx";

export type { BookPart } from "./book-tab.tsx";

type AccountProps = ComponentProps<typeof AccountScreen>;
type CheckInHooks = ComponentProps<typeof MyCodeScreen>["bookings"] &
  ComponentProps<typeof CheckInPinScreen>["bookings"];
type MissHooks = Pick<BookingsHooks, "useMyMisses">;

export type MemberTab = "home" | "book" | "calendar" | "training" | "account";

/** What a tab's screen is handed: where it is opened at, and the ways on from it. */
export type MemberTabContext = AppTabContext<MemberTab>;

/** The packs' sections of the account which are tabs here: Calendar and Training. */
const ARE_TABS = new Set(["bookings.mine", "bookings.bookings", "programs.training"]);

const TABS: readonly string[] = ["home", "book", "calendar", "training", "account"];

/** Whether a part names one of the app's own tabs. */
const isMemberTab = (tab: string): tab is MemberTab => TABS.includes(tab);

export function memberTabs({
  home = [],
  book = [],
  calendar,
  training,
  trainingParts = [],
  bookings,
  Qr,
  storage,
  hours,
  door,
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
  /** The Training tab's screen, which draws its own `Screen`: the Programs pack's `TrainingTab`. */
  training: ReactNode;
  /** Under the training, where its screen has `TabParts`: the member's levels. */
  trainingParts?: readonly TabPart[];
  bookings: ComponentProps<typeof TimetableScreen>["bookings"] &
    ComponentProps<typeof BookingsScreen>["bookings"] &
    CheckInHooks &
    MissHooks;
  /** Draws a QR code. With it, Account has the member's check-in code. */
  Qr?: QrCode;
  /** Keeps what they filter classes by on this phone. Without it the filter lasts while the app is open. */
  storage?: ComponentProps<typeof TimetableScreen>["storage"];
  /** `createOpeningHoursHooks`. With it, Account has when the gym is open and staffed. */
  hours?: ComponentProps<typeof OpeningHoursScreen>["hours"];
  /** `createDoorHooks`. With it, every tab has Get in while the gym lets people in by the app. */
  door?: ComponentProps<typeof GetInButton>["door"];
} & Omit<AccountProps, "title" | "onSignOut" | "childAgreed">): readonly [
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
      render: ({ open }) => (
        <HomeScreen
          bookings={bookings}
          onOpenBooking={(id) => open("calendar", id)}
          onBook={() => open("book")}
          bookLabel={bookLabel}
        />
      ),
    },
    {
      key: "book",
      label: t("gym.app.tab.book"),
      icon: CirclePlus,
      ownScreen: true,
      render: ({ at, show, open }) => (
        <BookTab
          at={at}
          context={{
            from: t("gym.app.titleBook"),
            show,
            open: (tab, id) => {
              if (isMemberTab(tab)) open(tab, id);
            },
          }}
          parts={[
            {
              key: "classes",
              label: t("gym.app.titleClasses"),
              render: ({ from }) => (
                <TimetableScreen
                  title={from}
                  bookings={bookings}
                  agreements={account.agreements}
                  storage={storage}
                />
              ),
            },
            ...book,
          ]}
        />
      ),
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
      render: ({ signOut }) => (
        <MemberAccount
          {...account}
          bookings={bookings}
          title={t("gym.app.titleAccount")}
          sections={sections.filter((s) => !ARE_TABS.has(s.key))}
          before={[...checkIn, ...opening]}
          rows={rows}
          childAgreed={(name) => t("gym.app.agree.childDone", { name })}
          onSignOut={signOut}
          // The account is gone and its tokens with it: the shell goes back to signing in.
          onDeleted={() => {
            account.onDeleted();
            void signOut().catch(() => undefined);
          }}
        />
      ),
    },
  ];
  if (!door) return tabs;
  // Across from every tab's title. The host says whether there is a button.
  const withGetIn = (tab: AppTab<MemberTab>): AppTab<MemberTab> => ({
    ...tab,
    headerRight: ({ show, open }) => (
      <GetInButton
        door={door}
        show={show}
        back={tab.label}
        agreements={account.agreements}
        birthDate={bookings}
        {...(hours ? { hours } : {})}
        {...(Qr
          ? { ownCode: (onBack) => <CheckIn bookings={bookings} Qr={Qr} onBack={onBack} /> }
          : {})}
        steps={{
          pay: () => open("account"),
          book: () => open("book"),
          plans: () => open("account"),
        }}
      />
    ),
  });
  const [first, ...rest] = tabs;
  return [withGetIn(first), ...rest.map(withGetIn)];
}

/** The account, with how many free late cancels are used where the business has them (stage 164). */
function MemberAccount({
  bookings,
  before,
  rows,
  ...account
}: Omit<AccountProps, "rows"> & {
  bookings: MissHooks;
  before: readonly AccountRow[];
  rows: readonly AccountRow[];
}) {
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
  return <AccountScreen {...account} rows={[...before, ...misses, ...rows]} />;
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
