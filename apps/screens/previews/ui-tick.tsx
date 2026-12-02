import { useState } from "react";
import { Tick } from "../../../blocks/ui-tick/tick.tsx";

export const width = 480;

function Row({ name, on = false, busy = false }: { name: string; on?: boolean; busy?: boolean }) {
  const [checked, setChecked] = useState(on);
  return (
    <div className="flex items-center gap-3">
      <Tick
        checked={checked}
        busy={busy}
        label={checked ? `${name} is here. Press to undo.` : `Check in ${name}`}
        onCheckedChange={setChecked}
      />
      <span className="text-sm">{name}</span>
    </div>
  );
}

export default function Preview() {
  return (
    <div className="grid gap-1">
      <Row name="Jordan Lee" on />
      <Row name="Maya Patel" />
      <Row name="Chris Okafor" busy />
    </div>
  );
}
