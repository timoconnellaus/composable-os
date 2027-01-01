import { WhatsChanged } from "../../../blocks/native-account-changes/changes.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { accountHooks } from "./data/account.ts";

const account = accountHooks("device");

/** Drawn as the account screen opens it from a pressed alert: on the new price it was about. */
export default function Preview() {
  return (
    <Screen title="What's changed">
      <WhatsChanged account={account} at="ntc_price" onPlan={() => () => {}} />
    </Screen>
  );
}
