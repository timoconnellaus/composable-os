// The shell on a phone as the design draws it: the header, a place's tabs and Today.
import { PhoneShellSample } from "./shell/phone-shell.tsx";

export default function ShellPhonePreview({ values }: { values: Record<string, string> }) {
  return <PhoneShellSample placeTabs={values.placeTabs !== "false"} />;
}
