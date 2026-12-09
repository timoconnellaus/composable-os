// The parts checks' drawing of Picker (stage 95): few is the options as toggles; many is a search
// with two chosen, and searching and nothing are words typed into it.
import { Picker } from "@composable-os/ui/components/picker";
import { useRef } from "react";
import { useTyped } from "./shell/typed.ts";

const few = ["Knee push-up", "Incline push-up", "Negative push-up", "Banded push-up"];
const many = [
  "Archer push-up",
  "Ring push-up",
  "Pike push-up",
  "Diamond push-up",
  "Decline push-up",
  "Plank",
  "Hollow hold",
  "Dead hang",
];
const TYPED: Record<string, string> = { searching: "pu", nothing: "zzz" };

export default function PickerPreview({ values }: { values: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = values.state ?? "few";
  useTyped(ref, TYPED[state]);
  const names = state === "few" ? few : many;
  return (
    <div ref={ref} className="w-[432px]">
      <Picker
        label="Easier versions"
        options={names.map((name) => ({ value: name, label: name }))}
        value={names.slice(0, 2)}
        onValueChange={() => {}}
      />
    </div>
  );
}
