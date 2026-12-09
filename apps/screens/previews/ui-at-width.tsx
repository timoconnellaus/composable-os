import { AtWidth } from "../../../blocks/ui-at-width/at-width.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-2 text-sm text-foreground">
      <AtWidth phone>
        <p className="rounded-md border border-border px-4 py-3">Drawn on a phone's width</p>
      </AtWidth>
      <AtWidth phone={false}>
        <p className="rounded-md border border-border px-4 py-3">Drawn on a wider window</p>
      </AtWidth>
    </div>
  );
}
