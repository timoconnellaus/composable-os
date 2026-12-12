// The parts checks' drawing of CountryPicker (stage 95): picked, empty, and unknown (typed, not picked).
import { CountryPicker } from "@composable-os/ui/components/place-inputs";

const VALUE: Record<string, string | null> = { picked: "AU", empty: null, unknown: "australia" };

export default function CountryPickerPreview({ values }: { values: Record<string, string> }) {
  return (
    <div className="w-80">
      <CountryPicker
        countries={["AU", "NZ", "GB"]}
        businessCountry="AU"
        value={VALUE[values.state ?? "picked"] ?? null}
        onValueChange={() => {}}
      />
    </div>
  );
}
