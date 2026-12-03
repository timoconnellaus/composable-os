import { useState } from "react";
import {
  type AddOption,
  MultiOptionPicker,
  OptionSearch,
  SingleOptionPicker,
} from "#/components/fields/option-picker";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";

const NAMES = [
  "Strength",
  "Mobility",
  "Handstands",
  "Rings",
  "Kettlebells",
  "Open gym",
  "Kids",
  "Seniors",
  "Olympic lifting",
  "Yoga",
];
const options = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const name = NAMES[i % NAMES.length] ?? "Class";
    const label = i < NAMES.length ? name : `${name} ${Math.floor(i / NAMES.length) + 1}`;
    return { value: label.toLowerCase().replace(/ /g, "-"), label };
  });
const LONG = [
  { value: "rehab", label: "Coming back from an injury with the physio's written go-ahead" },
  { value: "pregnancy", label: "Training through pregnancy and the first year after" },
  {
    value: "sport",
    label: "Pre-season strength and conditioning for netball, touch and rugby league",
  },
];

const add: AddOption = async () => {};
const refuse: AddOption = async () => {
  throw new Error("Only an admin can add to Class types.");
};

function Multi({ n, chosen = [], withAdd }: { n: number; chosen?: string[]; withAdd?: boolean }) {
  const [value, setValue] = useState<string[]>(chosen);
  return (
    <div className="max-w-md p-4">
      <MultiOptionPicker
        label="Class types"
        options={options(n)}
        value={value}
        onChange={(v) => setValue(v ?? [])}
        {...(withAdd ? { onAdd: add } : {})}
      />
    </div>
  );
}

function Single({
  n,
  chosen = null,
  withAdd,
}: {
  n: number;
  chosen?: string | null;
  withAdd?: boolean;
}) {
  const [value, setValue] = useState<string | null>(chosen);
  return (
    <div className="max-w-md p-4">
      <SingleOptionPicker
        label="Class type"
        options={options(n)}
        value={value}
        onChange={setValue}
        {...(withAdd ? { onAdd: add } : {})}
      />
    </div>
  );
}

function LongLabels() {
  const [value, setValue] = useState<string[]>(["rehab", "sport"]);
  return (
    <div className="max-w-md p-4">
      <MultiOptionPicker
        label="Goals"
        options={LONG}
        value={value}
        onChange={(v) => setValue(v ?? [])}
      />
    </div>
  );
}

/** The search list as it opens under a picker's button. */
const Search = ({
  n,
  chosen = [],
  onAdd,
  addHint,
  none,
}: {
  n: number;
  chosen?: string[];
  onAdd?: AddOption;
  addHint?: string;
  none?: boolean;
}) => (
  <div className="max-w-sm p-4">
    <div className="rounded-md border shadow-md">
      <OptionSearch
        label="Class types"
        options={options(n)}
        chosen={chosen}
        onPick={() => {}}
        onAdd={onAdd}
        addHint={addHint}
        none={none}
      />
    </div>
  </div>
);

const typing = (value: string) => [{ type: "[cmdk-input]", value }];

export default definePart({
  name: "OptionPicker",
  source: "apps/app/src/components/fields/option-picker.tsx",
  category: "Fields and editing",
  scenarios: {
    "Several: 3 options, shown whole": () => <Multi n={3} chosen={["mobility"]} />,
    "Several: 7 options, shown whole": () => <Multi n={7} chosen={["strength", "rings", "kids"]} />,
    "Several: 7 options, with Add": () => <Multi n={7} withAdd />,
    "Several: 8 options, searched": () => <Multi n={8} chosen={["strength", "seniors"]} />,
    "Several: 200 options, 30 chosen": () => (
      <Multi
        n={200}
        chosen={options(200)
          .filter((_, i) => i % 7 === 0)
          .map((o) => o.value)}
      />
    ),
    "Several: long labels": () => <LongLabels />,
    "Several: a value no longer offered": () => <Multi n={3} chosen={["mobility", "pilates"]} />,
    "One: 3 options": () => <Single n={3} chosen="strength" />,
    "One: 7 options, with Add": () => <Single n={7} withAdd />,
    "One: 200 options, searched": () => <Single n={200} chosen="rings-4" />,
    "One: nothing chosen": () => <Single n={30} />,
    "Search open: 200 options": {
      render: () => <Search n={200} chosen={["strength", "rings"]} />,
      height: 420,
    },
    "Search open: no match": {
      render: () => (
        <Act steps={typing("Aqua aerobics")}>
          <Search n={20} />
        </Act>
      ),
      height: 260,
    },
    "Search open: no match, Add offered": {
      render: () => (
        <Act steps={typing("Aqua aerobics")}>
          <Search n={20} onAdd={add} />
        </Act>
      ),
      height: 260,
    },
    "Search open: no match, who can add": {
      render: () => (
        <Act steps={typing("Aqua aerobics")}>
          <Search n={20} addHint="An admin can add it to Class types." />
        </Act>
      ),
      height: 260,
    },
    "Search open: another spelling of one there": {
      render: () => (
        <Act steps={typing("open-gym")}>
          <Search n={20} onAdd={add} />
        </Act>
      ),
      height: 260,
    },
    "Search open: adding refused": {
      render: () => (
        <Act steps={[...typing("Aqua aerobics"), { click: '[role="option"]', text: "Add" }]}>
          <Search n={20} onAdd={refuse} />
        </Act>
      ),
      height: 300,
    },
    "Search open: one, with None": {
      render: () => <Search n={12} chosen={["yoga"]} none />,
      height: 420,
    },
  },
});
