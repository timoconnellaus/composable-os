import { Checkbox } from "../../../blocks/ui-checkbox/checkbox.tsx";
import { Label } from "../../../blocks/ui-label/label.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2">
        <Checkbox id="reminders" defaultChecked />
        <Label htmlFor="reminders">Email me a reminder the day before</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="preview" />
        <Label htmlFor="preview">Free preview</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="waitlist" disabled />
        <Label htmlFor="waitlist">Join the waiting list (the class is not full)</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="terms" aria-invalid />
        <Label htmlFor="terms">I have read the waiver</Label>
      </div>
    </div>
  );
}
