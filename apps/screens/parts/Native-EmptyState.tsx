// The parts checks' preview of Native / EmptyState (stage 95): the design's mark, words and action.
import { EmptyState } from "../../../blocks/native-base/empty-state.tsx";

export default function Preview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <EmptyState
      icon="◎"
      title="No transfers yet"
      line="A line of detail"
      action={{ label: "New transfer", onPress: () => {} }}
    />
  );
}
