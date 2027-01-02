import { PerksScreen } from "../../../blocks/native-perks/perks-screen.tsx";
import { perksHooks } from "./data/friends.ts";

export default function Preview() {
  return <PerksScreen hooks={perksHooks} back="Account" onBack={() => {}} />;
}
