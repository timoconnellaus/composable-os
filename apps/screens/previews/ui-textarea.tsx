import { Label } from "../../../blocks/ui-label/label.tsx";
import { Textarea } from "../../../blocks/ui-textarea/textarea.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="cues">Coaching cues</Label>
        <Textarea
          id="cues"
          defaultValue={
            "Ribs down, squeeze the glutes.\nPush the floor away and look between the hands."
          }
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="note">Note for the member</Label>
        <Textarea id="note" placeholder="What should they work on next?" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="why">Why</Label>
        <Textarea id="why" aria-invalid defaultValue="ok" />
        <p className="text-destructive text-sm">Say a little more: at least three words.</p>
      </div>
    </div>
  );
}
