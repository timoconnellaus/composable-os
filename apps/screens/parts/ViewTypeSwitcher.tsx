// The switch between a list's kinds of view, with the design's words.
import { ViewTypeSwitcher } from "@composable-os/ui/components/data-table";

export default function ViewTypeSwitcherPreview({ values }: { values: Record<string, string> }) {
  return (
    <ViewTypeSwitcher
      current={(values.current ?? "table") as "table" | "board" | "calendar"}
      tableLabel="Table"
      boardLabel="Board"
      calendarLabel="Calendar"
    />
  );
}
