import { Button } from "../../../blocks/ui-button/button.tsx";
import { EmptyState } from "../../../blocks/ui-empty-state/empty-state.tsx";

export const width = 560;

export default function Preview() {
  return (
    <div className="grid gap-5">
      <EmptyState title="No courses yet." />
      <EmptyState
        title="No classes in these days."
        description="The timetable shows the classes the gym has set for the next two weeks."
        action={<Button variant="outline">Show the next fortnight</Button>}
      />
    </div>
  );
}
