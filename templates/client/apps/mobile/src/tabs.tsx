// The app's tabs, on the shared phone shell (the native-app block): Home, and Account (src/account.tsx).
// The file is yours: give each tab its screen. `cos add bookings-native-member-app`, with Bookings,
// Memberships, Programs, Content and Levels in product.ts, writes a gym's five here in its place (Home, Book, Calendar,
// Training, Account) while it is as cos wrote it.
import { House, UserRound } from "lucide-react-native";
import { useMemo } from "react";
import { type AppParts, useAccount } from "./account.tsx";
import { AccountScreen } from "./blocks/native-account/account-screen.tsx";
import type { AppTab } from "./blocks/native-app/app-shell.tsx";
import { Text } from "./blocks/native-base/text.tsx";

export type TabKey = "home" | "account";

/** Every tab's key, for a link into the app. */
export const TAB_KEYS: readonly TabKey[] = ["home", "account"];

export function useTabs(app: AppParts): readonly [AppTab<TabKey>, ...AppTab<TabKey>[]] {
  const account = useAccount(app);
  return useMemo(
    () => [
      {
        key: "home",
        label: "Home",
        icon: House,
        render: () => (
          <Text size="title" weight="semibold">
            Welcome
          </Text>
        ),
      },
      {
        key: "account",
        label: "Account",
        icon: UserRound,
        ownScreen: true,
        render: ({ signOut, at }) => (
          <AccountScreen
            {...account}
            at={at}
            onSignOut={signOut}
            // The account is gone and its tokens with it: the shell goes back to signing in.
            onDeleted={() => void signOut().catch(() => undefined)}
          />
        ),
      },
    ],
    [account],
  );
}
