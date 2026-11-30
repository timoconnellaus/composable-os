import { useState } from "react";
import { Picker } from "../../../blocks/ui-picker/picker.tsx";

export const width = 480;

const FEW = [
  { value: "knee", label: "Knee push-up" },
  { value: "incline", label: "Incline push-up" },
  { value: "negative", label: "Negative push-up" },
];

const MANY = [
  "Archer push-up",
  "Clap push-up",
  "Decline push-up",
  "Diamond push-up",
  "Pike push-up",
  "Pseudo planche push-up",
  "Ring push-up",
  "Typewriter push-up",
  "Wide push-up",
].map((label) => ({ value: label.toLowerCase().replace(/ /g, "-"), label }));

export default function Preview() {
  const [few, setFew] = useState(["knee", "incline"]);
  const [many, setMany] = useState(["archer-push-up", "ring-push-up"]);
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <span className="font-medium text-sm">Easier versions (up to seven: all shown)</span>
        <Picker label="Easier versions" options={FEW} value={few} onValueChange={setFew} />
      </div>
      <div className="grid gap-2">
        <span className="font-medium text-sm">Harder versions (more: a search)</span>
        <Picker label="Harder versions" options={MANY} value={many} onValueChange={setMany} />
      </div>
    </div>
  );
}
