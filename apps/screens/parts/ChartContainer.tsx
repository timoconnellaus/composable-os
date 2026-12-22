// The parts checks' drawing of ChartContainer (stage 95): the design's sample, two series of bars
// over six months, with its key.
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
} from "@composable-os/ui/components/chart";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";

const CONFIG = {
  booked: { label: "Booked", color: "var(--chart-1)" },
  attended: { label: "Attended", color: "var(--chart-2)" },
};
const DATA = [
  { month: "Jan", booked: 186, attended: 80 },
  { month: "Feb", booked: 305, attended: 200 },
  { month: "Mar", booked: 237, attended: 120 },
  { month: "Apr", booked: 73, attended: 190 },
  { month: "May", booked: 209, attended: 130 },
  { month: "Jun", booked: 214, attended: 140 },
];

export default function ChartContainerPreview(_: { values: Record<string, string> }) {
  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-[270px] w-[480px]">
      <BarChart data={DATA} barSize={24} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
        <Bar dataKey="booked" fill="var(--color-booked)" radius={4} isAnimationActive={false} />
        <Bar dataKey="attended" fill="var(--color-attended)" radius={4} isAnimationActive={false} />
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  );
}
