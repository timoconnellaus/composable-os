// The parts checks' preview of Native / ActionBar: the bar with the design's one action in it.
import { ActionBar } from "../../../blocks/native-base/action-bar.tsx";
import { Button } from "../../../blocks/native-base/button.tsx";

export default function Preview() {
  return (
    <ActionBar actions={<Button label="Send 3 parts to Van 2" size="large" onPress={() => {}} />} />
  );
}
