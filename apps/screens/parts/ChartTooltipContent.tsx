// The parts checks' drawing of ChartTooltipContent (stage 95): the tip over January's two bars,
// as wide as the design's (Recharts draws nothing in a container with no height).
import { ChartContainer, ChartTooltipContent } from "@composable-os/ui/components/chart";

const CONFIG = {
  booked: { label: "Booked", color: "var(--chart-1)" },
  attended: { label: "Attended", color: "var(--chart-2)" },
};
const PAYLOAD = [
  { name: "booked", dataKey: "booked", value: 186, color: "var(--chart-1)" },
  { name: "attended", dataKey: "attended", value: 80, color: "var(--chart-2)" },
];

export default function ChartTooltipContentPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const indicator = (values.indicator ?? "dot") as "dot" | "line" | "dashed";
  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-[74px] w-40 justify-start">
      <ChartTooltipContent
        active
        className="w-40"
        indicator={indicator}
        label={texts.label ?? "January"}
        payload={PAYLOAD}
      />
    </ChartContainer>
  );
}
