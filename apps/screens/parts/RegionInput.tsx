// The parts checks' drawing of RegionInput (stage 95): picked from Australia's, free text where the
// country has no list, and unknown (typed, and not one of the country's).
import { RegionInput } from "@composable-os/ui/components/place-inputs";

const AU = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland" };

export default function RegionInputPreview({ values }: { values: Record<string, string> }) {
  const state = values.state ?? "picked";
  return (
    <div className="w-80">
      <RegionInput
        country={state === "free text" ? "NZ" : "AU"}
        regions={state === "free text" ? null : AU}
        value={{ picked: "NSW", "free text": "Auckland", unknown: "Sydney" }[state] ?? null}
        onValueChange={() => {}}
      />
    </div>
  );
}
