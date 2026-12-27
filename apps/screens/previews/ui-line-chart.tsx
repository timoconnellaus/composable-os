import { LineChart } from "../../../blocks/ui-line-chart/line-chart.tsx";

export const width = 480;

export default function Preview() {
  return (
    <LineChart
      label="Heaviest set, week by week"
      points={[
        { label: "60 kg", value: 60 },
        { label: "62.5 kg", value: 62.5 },
        { label: "62.5 kg", value: 62.5 },
        { label: "67.5 kg", value: 67.5 },
        { label: "70 kg", value: 70 },
      ]}
    />
  );
}
