import { Label } from "../../../blocks/ui-label/label.tsx";
import { RadioGroup, RadioGroupItem } from "../../../blocks/ui-radio-group/radio-group.tsx";

export const width = 480;

export default function Preview() {
  return (
    <RadioGroup defaultValue="card" aria-label="How they paid">
      <div className="flex items-center gap-2">
        <RadioGroupItem id="pass" value="pass" />
        <Label htmlFor="pass">Their pass (2 classes left)</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem id="card" value="card" />
        <Label htmlFor="card">Paid at the desk</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem id="free" value="free" disabled />
        <Label htmlFor="free">Free trial (already used)</Label>
      </div>
    </RadioGroup>
  );
}
