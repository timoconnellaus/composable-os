import { Kbd, KbdGroup } from "@composable-os/ui/components/kbd";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Kbd",
  source: "packages/ui/src/components/kbd.tsx",
  category: "Layout and data",
  scenarios: {
    "Single keys": () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
        <Kbd>Esc</Kbd>
        <Kbd>Enter</Kbd>
      </div>
    ),
    "A group in a sentence": () => (
      <p className="p-4 text-sm">
        Press{" "}
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>{" "}
        to find a member, or <Kbd>N</Kbd> to add a booking.
      </p>
    ),
  },
});
