import { YourPerks } from "../../../blocks/web-perks/perks.tsx";
import { perksHooks } from "./data/friends.ts";

export const width = 720;

export default function Preview() {
  return <YourPerks hooks={perksHooks} />;
}
