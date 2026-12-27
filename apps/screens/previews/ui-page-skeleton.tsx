import { PageSkeleton, SKELETON_SHAPES } from "../../../blocks/ui-page-skeleton/page-skeleton.tsx";

export const width = 1100;

export default function Preview() {
  return (
    <div className="grid gap-10">
      {SKELETON_SHAPES.map((shape) => (
        <PageSkeleton key={shape} shape={shape} label={shape} />
      ))}
      <PageSkeleton shape="list" label="in another page" inPage />
    </div>
  );
}
