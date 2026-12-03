import { Button } from "../../../blocks/ui-button/button.tsx";
import { EmptyState } from "../../../blocks/ui-empty-state/empty-state.tsx";

export const width = 560;

// The two ways an empty state is written: with the first step, or with the named reason there is
// none from here and what fills it.
export default function Preview() {
  return (
    <div className="grid gap-5">
      <EmptyState
        title="No class types yet"
        description="Class types set how a class is booked: its length, its colour and who may come."
        action={<Button>Add a class type</Button>}
      />
      <EmptyState
        title="No memberships are on sale yet"
        noFirstStep="someone-else-adds"
        description="Memberships you can join show here once the gym puts one on sale."
      />
    </div>
  );
}
