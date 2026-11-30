import { Separator } from "../../../blocks/ui-separator/separator.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid gap-4 text-sm">
      <p>Morning HIIT, 6:00 am</p>
      <Separator />
      <p>Lunchtime mobility, 12:30 pm</p>
      <Separator />
      <div className="flex h-5 items-center gap-3">
        <span>12 booked</span>
        <Separator orientation="vertical" />
        <span>3 waiting</span>
        <Separator orientation="vertical" />
        <span>5 places left</span>
      </div>
    </div>
  );
}
