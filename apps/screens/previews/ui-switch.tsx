import { Label } from "../../../blocks/ui-label/label.tsx";
import { Switch } from "../../../blocks/ui-switch/switch.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="waitlist">Waiting list</Label>
        <Switch id="waitlist" defaultChecked />
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="late">Charge for a late cancel</Label>
        <Switch id="late" />
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="sms">Text reminders (no sender connected)</Label>
        <Switch id="sms" disabled />
      </div>
    </div>
  );
}
