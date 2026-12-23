import { CalendarDays, Truck, UserRound } from "lucide-react-native";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { StaffAccount } from "../../../blocks/native-app/staff-account.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";

// A signed-in staff app on its Account tab, with made-up names.
const session = {
  signedIn: async () => true,
  requestCode: async () => true,
  signIn: async () => true,
  signOut: async () => {},
};

export default function Preview() {
  return (
    <AppShell
      session={session}
      onSignedOut={() => {}}
      tabs={[
        {
          key: "account",
          label: "Account",
          icon: UserRound,
          render: ({ signOut }) => (
            <StaffAccount
              name="Sam Okafor"
              email="sam@example.com"
              business="Kestrel Electrical"
              onSignOut={signOut}
            />
          ),
        },
        { key: "day", label: "My day", icon: CalendarDays, render: () => <Text>My day</Text> },
        { key: "stock", label: "Van stock", icon: Truck, render: () => <Text>Van stock</Text> },
      ]}
    />
  );
}
