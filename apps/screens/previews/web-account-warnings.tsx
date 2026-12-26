import { YourWarnings } from "../../../blocks/web-account-warnings/warnings.tsx";
import { warningsHooks } from "./data/warnings.ts";

export const width = 720;

export default function Preview() {
  return <YourWarnings warnings={warningsHooks} />;
}
