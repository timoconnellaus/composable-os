// A gym's phone app for its members (agreed mock-up:
// .kim/mockups/gym/members-app-two-themes/the-members-app.html): the four tabs a member gets on
// the shared app shell (native-app). Training, Classes, Bookings and Account. Training is the
// Programs pack's screen, which the app passes in. The app signs the member in, makes the hooks
// and starts the shell:
//
//   const tabs = useMemo(() => memberTabs({ training: <TrainingTab … />, bookings, … }), […]);
//   <AppShell session={session} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} />
//
// What must be agreed to before a booking is agreed to on the way to it, from "Book class"
// (agreed mock-ups: .kim/mockups/gym/agree-before-booking/).
import { t } from "@composable-os/pack-bookings/messages";
import { Bookmark, CalendarDays, UserRound, Zap } from "lucide-react-native";
import { type ComponentProps, type ReactNode, useState } from "react";
import { MyCodeScreen } from "../bookings-native-check-in/my-code-view.tsx";
import { CheckInPinScreen } from "../bookings-native-check-in/pin-view.tsx";
import type { QrCode } from "../bookings-native-parts/check-in-code.tsx";
import { BookingsScreen } from "../bookings-native-timetable/bookings-screen.tsx";
import { TimetableScreen } from "../bookings-native-timetable/timetable-screen.tsx";
import { type AccountRow, AccountScreen } from "../native-account/account-screen.tsx";
import type { AppTab } from "../native-app/app-shell.tsx";
import { OpeningHoursScreen } from "../native-opening-hours/opening-hours-screen.tsx";

type AccountProps = ComponentProps<typeof AccountScreen>;
type CheckInHooks = ComponentProps<typeof MyCodeScreen>["bookings"] &
  ComponentProps<typeof CheckInPinScreen>["bookings"];

export type MemberTab = "training" | "classes" | "bookings" | "account";

/** The packs' sections of the account which are tabs here: Bookings and Training. */
const ARE_TABS = new Set(["bookings.mine", "bookings.bookings", "programs.training"]);

export function memberTabs({
  training,
  bookings,
  Qr,
  hours,
  sections = [],
  rows = [],
  ...account
}: {
  /** The Programs pack's `TrainingTab`. */
  training: ReactNode;
  bookings: ComponentProps<typeof TimetableScreen>["bookings"] &
    ComponentProps<typeof BookingsScreen>["bookings"] &
    CheckInHooks;
  /** Draws a QR code. With it, Account has the member's check-in code. */
  Qr?: QrCode;
  /** `createOpeningHoursHooks`. With it, Account has when the gym is open and staffed. */
  hours?: ComponentProps<typeof OpeningHoursScreen>["hours"];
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
  return [
    {
      key: "training",
      label: t("gym.app.tab.training"),
      icon: Zap,
      ownScreen: true,
      render: () => training,
    },
    {
      key: "classes",
      label: t("gym.app.tab.classes"),
      icon: CalendarDays,
      ownScreen: true,
      render: () => <TimetableScreen bookings={bookings} agreements={account.agreements} />,
    },
    {
      key: "bookings",
      label: t("gym.app.tab.bookings"),
      icon: Bookmark,
      ownScreen: true,
      render: ({ open }) => (
        <BookingsScreen bookings={bookings} onSeeClasses={() => open("classes")} />
      ),
    },
    {
      key: "account",
      label: t("gym.app.tab.account"),
      icon: UserRound,
      ownScreen: true,
      render: ({ signOut }) => (
        <AccountScreen
          {...account}
          title={t("gym.app.titleAccount")}
          sections={sections.filter((s) => !ARE_TABS.has(s.key))}
          rows={[...checkIn, ...opening, ...rows]}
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
