import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "../../../blocks/ui-empty/empty.tsx";

export const width = 560;

export default function Preview() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>No exercises yet</EmptyTitle>
        <EmptyDescription>
          The bank holds the exercises your programs are built from. Add the first, or start from a
          set of common ones.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex gap-2">
          <Button>Add an exercise</Button>
          <Button variant="outline">Use the starter set</Button>
        </div>
      </EmptyContent>
    </Empty>
  );
}
