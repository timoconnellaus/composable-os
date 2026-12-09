// The parts checks' drawing of RadarChart (stage 95): the library's two variants are the web with
// a set of axis names and no shape, and in code the names are data.
import { RadarChart } from "@composable-os/ui/components/radar-chart";

const AXES: Record<string, string[]> = {
  types: [
    "Strength",
    "Power",
    "Muscle",
    "Muscular endurance",
    "Conditioning",
    "Aerobic endurance",
    "Skill",
    "Mobility",
    "Stability and balance",
  ],
  areas: ["Push", "Pull", "Legs", "Core", "Full body"],
};

export default function RadarChartPreview({ values }: { values: Record<string, string> }) {
  return <RadarChart label="Radar chart" axes={AXES[values.axes ?? "types"] ?? []} />;
}
