import { YourCredit } from "../../../blocks/native-account-credit/credit.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { creditHooks } from "./data/credit.ts";

/** Drawn as the account screen opens it: on a screen of its own, under the section's name. */
export default function Preview() {
  return (
    <Screen title="Gym credit">
      <YourCredit credit={creditHooks} />
    </Screen>
  );
}
