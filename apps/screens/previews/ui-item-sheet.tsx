import { Button } from "../../../blocks/ui-button/button.tsx";
import { ItemSheet } from "../../../blocks/ui-item-sheet/item-sheet.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="h-120">
      <ItemSheet
        open
        // In the picture, not at the edge of the window it is taken in.
        className="right-auto left-64 h-120 w-96"
        title="Gymnastics strength"
        description="Tue 8 Dec, 6:00 pm · Studio 1 · Tess Walker"
        footer={
          <>
            <Button>Book</Button>
            <Button variant="outline">Join the waitlist</Button>
          </>
        }
      />
    </div>
  );
}
