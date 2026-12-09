// The parts checks' drawing of ChartLegendContent (stage 95): a chart's key reads its series from
// the chart it sits in, here two, booked and attended.
import { ChartContainer, ChartLegendContent } from "@composable-os/ui/components/chart";

const CONFIG = {
  booked: { label: "Booked", color: "var(--chart-1)" },
  attended: { label: "Attended", color: "var(--chart-2)" },
};
const SERIES = [
  { value: "booked", dataKey: "booked", color: "var(--chart-1)" },
  { value: "attended", dataKey: "attended", color: "var(--chart-2)" },
];

export default function ChartLegendContentPreview({ values }: { values: Record<string, string> }) {
  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-10 justify-start">
      {/* Recharts' container gives what it holds no width of its own: the key is as wide as its words. */}
      <ChartLegendContent
        className="w-max"
        payload={SERIES}
        verticalAlign={values.verticalAlign === "top" ? "top" : "bottom"}
      />
    </ChartContainer>
  );
}
