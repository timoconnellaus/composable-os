import { PageCount } from "../../../blocks/ui-page-header/page-header.tsx";

export const width = 240;

export default function Preview() {
  return (
    <div className="flex items-center gap-2 p-4">
      <span className="text-sm font-medium">People</span>
      <PageCount value={6000} noun="people" />
      <PageCount value={10000} capped noun="people" />
    </div>
  );
}
