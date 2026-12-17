import { useState } from "react";
import { type WeeklyTime, WeeklyTimes } from "../../../blocks/ui-weekly-times/weekly-times.tsx";

export const width = 440;

export default function Preview() {
  const [times, setTimes] = useState<WeeklyTime[]>([
    { id: "morning", days: ["mon", "thu"], starts: "06:00", length: "60" },
    { id: "evening", days: ["tue", "thu"], starts: "18:00", length: "60" },
  ]);
  return <WeeklyTimes value={times} onChange={setTimes} />;
}
