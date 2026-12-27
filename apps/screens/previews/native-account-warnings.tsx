import { YourWarnings } from "../../../blocks/native-account-warnings/warnings.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { warningsHooks } from "./data/warnings.ts";

/** Drawn as the account screen opens it: on a screen of its own, under the section's name. */
export default function Preview() {
  return (
    <Screen title="Warnings">
      <YourWarnings warnings={warningsHooks} />
    </Screen>
  );
}
