// The parts checks' drawing of SearchSelectContent (stage 95): SearchSelect opened, the business's
// zone first and the rest under All.
import { SearchSelect } from "@composable-os/ui/components/search-select";
import { useRef } from "react";
import { usePressed } from "./shell/typed.ts";

const OPTIONS = [
  { value: "Australia/Sydney", label: "Sydney", detail: "Australia · GMT+11" },
  { value: "Australia/Adelaide", label: "Adelaide", detail: "Australia · GMT+10:30" },
  { value: "Pacific/Auckland", label: "Auckland", detail: "New Zealand · GMT+13" },
  { value: "Australia/Brisbane", label: "Brisbane", detail: "Australia · GMT+10" },
  { value: "Australia/Darwin", label: "Darwin", detail: "Australia · GMT+9:30" },
];

export default function SearchSelectContentPreview(_: { values: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  usePressed(ref);
  return (
    <div ref={ref} className="h-[320px] w-96">
      <SearchSelect
        label="Time zone"
        options={OPTIONS}
        pinned={["Australia/Sydney"]}
        pinnedLabel="The business's"
        value={null}
        onValueChange={() => {}}
      />
    </div>
  );
}
