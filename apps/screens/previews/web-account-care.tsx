import { YourCare } from "../../../blocks/web-account-care/care.tsx";
import { accountHooks } from "./data/account.ts";

const account = accountHooks("browser");

export const width = 720;

export default function Preview() {
  return <YourCare account={account} />;
}
