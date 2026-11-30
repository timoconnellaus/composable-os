import { Toggle } from "../../../blocks/ui-toggle/toggle.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Toggle defaultPressed>Shown to members</Toggle>
      <Toggle>Pinned</Toggle>
      <Toggle variant="outline" defaultPressed>
        Only mine
      </Toggle>
      <Toggle variant="outline" size="sm">
        Past classes
      </Toggle>
      <Toggle variant="outline" disabled>
        Archived
      </Toggle>
    </div>
  );
}
