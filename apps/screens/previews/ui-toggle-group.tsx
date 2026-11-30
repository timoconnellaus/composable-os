import { ToggleGroup, ToggleGroupItem } from "../../../blocks/ui-toggle-group/toggle-group.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <span className="font-medium text-sm">Session (pick one)</span>
        <ToggleGroup type="single" variant="outline" defaultValue="mon" aria-label="Session">
          <ToggleGroupItem value="mon">Monday</ToggleGroupItem>
          <ToggleGroupItem value="thu">Thursday</ToggleGroupItem>
          <ToggleGroupItem value="sat">Saturday</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="grid gap-2">
        <span className="font-medium text-sm">Easier versions (pick any)</span>
        <ToggleGroup
          type="multiple"
          variant="outline"
          spacing={2}
          className="flex-wrap"
          defaultValue={["knee", "incline"]}
          aria-label="Easier versions"
        >
          <ToggleGroupItem value="knee">Knee push-up</ToggleGroupItem>
          <ToggleGroupItem value="incline">Incline push-up</ToggleGroupItem>
          <ToggleGroupItem value="negative">Negative push-up</ToggleGroupItem>
          <ToggleGroupItem value="band" disabled>
            Banded push-up
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  );
}
