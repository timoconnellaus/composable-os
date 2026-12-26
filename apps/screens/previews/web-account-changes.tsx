import { WhatsChanged } from "../../../blocks/web-account-changes/changes.tsx";
import { accountHooks } from "./data/account.ts";

const account = accountHooks("browser");

export const width = 720;

export default function Preview() {
  return <WhatsChanged account={account} at="ntc_price" onPlan={() => () => {}} />;
}
