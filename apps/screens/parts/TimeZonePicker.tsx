// The parts checks' drawing of TimeZonePicker (stage 95): picked, empty (the business's zone), and
// unknown. Its offsets are today's, so Sydney is GMT+11 in the southern summer the design shows.
import { TimeZonePicker } from "@composable-os/ui/components/place-inputs";

const VALUE: Record<string, string | null> = {
  picked: "Australia/Sydney",
  empty: null,
  unknown: "Sydney time",
};

export default function TimeZonePickerPreview({ values }: { values: Record<string, string> }) {
  return (
    <div className="w-80">
      <TimeZonePicker
        zones={["Australia/Sydney", "Australia/Perth", "Pacific/Auckland"]}
        businessZone="Australia/Sydney"
        allowEmpty
        value={VALUE[values.state ?? "picked"] ?? null}
        onValueChange={() => {}}
      />
    </div>
  );
}
