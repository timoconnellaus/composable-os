import { useState } from "react";
import { DifferentAt } from "../../../blocks/ui-different-at/different-at.tsx";
import { Input } from "../../../blocks/ui-input/input.tsx";

export const width = 520;

const LOCATIONS = [
  { id: "lane", name: "Kestrel Lane" },
  { id: "road", name: "Harbour Road" },
  { id: "park", name: "Station Park" },
];

function Cancelling({ first }: { first: Record<string, string> }) {
  const [at, setAt] = useState(first);
  return (
    <div className="grid gap-1">
      <span className="text-sm">Cancel until 2 hours before</span>
      <DifferentAt label="Cancelling" locations={LOCATIONS} value={at} onChange={setAt} start="2">
        {({ value, set, label }) => (
          <>
            <Input
              className="w-20"
              inputMode="numeric"
              aria-label={label}
              value={value}
              onChange={(e) => set(e.target.value)}
            />
            <span>hours before</span>
          </>
        )}
      </DifferentAt>
    </div>
  );
}

/** The same everywhere; then different at one of three locations. */
export default function Preview() {
  return (
    <div className="grid gap-6">
      <Cancelling first={{}} />
      <Cancelling first={{ road: "12" }} />
    </div>
  );
}
