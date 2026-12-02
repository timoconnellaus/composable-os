import { Thumbs } from "../../../blocks/ui-thumbs/thumbs.tsx";

export const width = 480;

const picture = (id: string) => ({ src: `/api/media/${id}`, key: id });

export default function Preview() {
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <Thumbs images={[picture("tee")]} />
        <span className="text-sm">Club tee (M)</span>
      </div>
      <div className="flex items-center gap-3">
        <Thumbs images={[picture("bag"), picture("shaker")]} />
        <span className="text-sm">Gym bag, Shaker</span>
      </div>
      <div className="flex items-center gap-3">
        <Thumbs
          images={[picture("straps"), picture("chalk"), picture("tee"), picture("bag")]}
          label="4 items"
        />
        <span className="text-sm">Lifting straps, Chalk bag and 2 more</span>
      </div>
      <div className="flex items-center gap-3">
        <Thumbs images={[{ src: null }]} fallback="G" />
        <span className="text-sm">Gift card (no picture)</span>
      </div>
    </div>
  );
}
