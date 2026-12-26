import { FamilyScreen } from "../../../blocks/native-account-family/family.tsx";
import { accountHooks } from "./data/account.ts";

const account = accountHooks("device");

/** One child, as the account's Family rows open it. */
export default function Preview() {
  return (
    <FamilyScreen
      account={account}
      at={{ child: "per_leo" }}
      back="Account"
      onBack={() => {}}
      onManage={() => {}}
    />
  );
}
