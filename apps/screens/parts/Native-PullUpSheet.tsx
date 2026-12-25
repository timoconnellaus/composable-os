// The parts checks' preview of Native / PullUpSheet: its content is the screen's, so the design holds
// an empty place 40 high there, and so does this. With a handle that is pressed, and with one that
// is only drawn.
import { View } from "react-native";
import { PullUpSheet } from "../../../blocks/native-base/pull-up-sheet.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  const content = <View style={{ height: 40 }} />;
  return values.pressed === "true" ? (
    <PullUpSheet content={content} handleLabel="Show the run" onHandle={() => {}} />
  ) : (
    <PullUpSheet content={content} />
  );
}
