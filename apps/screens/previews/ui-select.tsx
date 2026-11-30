import { Label } from "../../../blocks/ui-label/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../blocks/ui-select/select.tsx";

export const width = 480;
// The list open on the last select, where it has room: a choice ticked, "Any coach" to clear it.
export const click = { role: "combobox", name: "Coach" };

const CLASSES = ["Morning HIIT", "Lunchtime mobility", "Evening strength"];
const COACHES = ["Jordan Lee", "Priya Nair", "Sam Okafor", "Mia Rossi"];

export default function Preview() {
  return (
    <div className="grid gap-5 pb-40">
      <div className="grid gap-2">
        <Label htmlFor="class">Class</Label>
        <Select defaultValue="Morning HIIT">
          <SelectTrigger id="class" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CLASSES.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="plan">Move to</Label>
        <Select>
          <SelectTrigger id="plan" className="w-full">
            <SelectValue placeholder="Choose a plan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="three">Three a week</SelectItem>
            <SelectItem value="unlimited">Unlimited</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="level">Level</Label>
        <Select defaultValue="2" disabled>
          <SelectTrigger id="level" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="2">Level 2</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="coach">Coach</Label>
        <Select defaultValue="Priya Nair" none="Any coach">
          <SelectTrigger id="coach" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {COACHES.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
