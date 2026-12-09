// The parts checks' preview of Native / StripCard: its content is the screen's, so the design holds
// an empty place 40 high there, and so does this.
import { View } from "react-native";
import { StripCard } from "../../../blocks/native-base/strip-card.tsx";

export default function Preview() {
  return <StripCard content={<View style={{ height: 40 }} />} />;
}
