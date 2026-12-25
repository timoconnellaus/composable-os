import { YourCredit } from "../../../blocks/web-account-credit/credit.tsx";
import { creditHooks } from "./data/credit.ts";

export const width = 720;

export default function Preview() {
  return <YourCredit credit={creditHooks} />;
}
