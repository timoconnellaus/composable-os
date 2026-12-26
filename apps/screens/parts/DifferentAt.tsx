// The parts checks' drawing of DifferentAt (stage 168): the same at every location, then different at
// one of three.
import { DifferentAt } from "@composable-os/ui/components/different-at";
import { Input } from "@composable-os/ui/components/input";

const LOCATIONS = [
  { id: "lane", name: "Kestrel Lane" },
  { id: "road", name: "Harbour Road" },
  { id: "park", name: "Station Park" },
];

export default function DifferentAtPreview({ values }: { values: Record<string, string> }) {
  return (
    <div className="w-120">
      <DifferentAt
        label="Cancelling"
        locations={LOCATIONS}
        value={values.differs === "one" ? { road: "12" } : ({} as Record<string, string>)}
        onChange={() => {}}
        start="2"
      >
        {({ value, label }) => (
          <Input className="w-20" readOnly inputMode="numeric" aria-label={label} value={value} />
        )}
      </DifferentAt>
    </div>
  );
}
