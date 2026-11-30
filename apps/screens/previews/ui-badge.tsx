import { Badge } from "../../../blocks/ui-badge/badge.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Booked</Badge>
      <Badge variant="secondary">Waiting list</Badge>
      <Badge variant="outline">Draft</Badge>
      <Badge variant="destructive">Late cancel</Badge>
    </div>
  );
}
