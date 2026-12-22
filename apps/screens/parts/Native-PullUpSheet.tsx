// The parts checks' preview of Native / PullUpSheet: its content is the screen's, so the design holds
// an empty place 40 high there, and so does this.
import { View } from "react-native";
import { PullUpSheet } from "../../../blocks/native-base/pull-up-sheet.tsx";

export default function Preview() {
  return <PullUpSheet content={<View style={{ height: 40 }} />} />;
}
