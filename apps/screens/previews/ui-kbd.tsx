import { Kbd, KbdGroup } from "../../../blocks/ui-kbd/kbd.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <span className="flex items-center gap-2">
        Add to the library <Kbd>↵</Kbd>
      </span>
      <span className="flex items-center gap-2">
        Search
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </span>
    </div>
  );
}
