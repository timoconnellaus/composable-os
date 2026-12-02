import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Picker, type PickerOption } from "@composable-os/ui/components/picker";
import { type ComponentProps, type ReactNode, useState } from "react";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";

const MOVES = [
  "Back squat",
  "Front squat",
  "Goblet squat",
  "Box squat",
  "Split squat",
  "Deadlift",
  "Romanian deadlift",
  "Trap-bar deadlift",
  "Kettlebell swing",
  "Hip thrust",
  "Bench press",
  "Push-up",
  "Overhead press",
  "Push press",
  "Pull-up",
  "Chin-up",
  "Ring row",
  "Bent-over row",
  "Farmer's carry",
  "Plank",
];
const VARIANTS = [
  "",
  " (paused)",
  " (tempo 3-1-1)",
  " (banded)",
  " (single-arm)",
  " (deficit)",
  " (half-kneeling)",
  " (with a pause at the bottom)",
  " (light)",
  " (heavy)",
];
/** 200 exercises from the bank. */
const BANK: PickerOption[] = Array.from({ length: 200 }, (_, i) => ({
  value: `e${i}`,
  label: `${MOVES[i % 20]}${VARIANTS[Math.floor(i / 20)]}`,
}));
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => ({ value: d, label: d }));
const LONG: PickerOption[] = [
  { value: "a", label: "Members on the unlimited plan who haven't booked in 30 days" },
  { value: "b", label: "Everyone who came to a free trial class this month" },
  { value: "c", label: "Coaches and front-desk staff" },
  { value: "d", label: "Members whose card payment failed at the last billing run" },
];

/** Opens the picker once it is drawn, and types `query` into its search. */
function Opened({ children, query }: { children: ReactNode; query?: string }) {
  return (
    <Act
      steps={[
        { click: "[data-slot=picker-trigger]" },
        ...(query ? [{ wait: 150 }, { type: "[cmdk-input]", value: query }] : []),
      ]}
    >
      {children}
    </Act>
  );
}

function Pick({
  label,
  options,
  initial = [],
  ...props
}: {
  label: string;
  options: PickerOption[];
  initial?: string[];
} & Partial<ComponentProps<typeof Picker>>) {
  const [value, setValue] = useState(initial);
  return (
    <Field data-invalid={props.invalid || undefined}>
      <FieldLabel htmlFor="picker">{label}</FieldLabel>
      <Picker
        id="picker"
        label={label}
        options={options}
        value={value}
        onValueChange={setValue}
        {...props}
      />
      {props.invalid ? (
        <FieldError>Pick at least one easier version.</FieldError>
      ) : (
        <FieldDescription>{value.length} chosen.</FieldDescription>
      )}
    </Field>
  );
}

const TWENTY = BANK.filter((_, i) => i % 10 === 0).map((o) => o.value);

export default definePart({
  name: "Picker",
  source: "packages/ui/src/components/picker.tsx",
  category: "Form controls",
  scenarios: {
    "3 options": () => (
      <div className="p-4">
        <Pick
          label="Levels"
          options={[
            { value: "beginner", label: "Beginner" },
            { value: "intermediate", label: "Intermediate" },
            { value: "advanced", label: "Advanced" },
          ]}
          initial={["beginner"]}
        />
      </div>
    ),
    "7 options": {
      note: "the most it shows whole",
      render: () => (
        <div className="p-4">
          <Pick label="Days it runs" options={DAYS} initial={["Mon", "Wed", "Fri"]} />
        </div>
      ),
    },
    "8 options": {
      note: "one more and it is a field that opens a list",
      render: () => (
        <div className="p-4">
          <Pick
            label="Days it runs"
            options={[...DAYS, { value: "hol", label: "Public holidays" }]}
            initial={["Mon"]}
          />
        </div>
      ),
    },
    "200 options, nothing chosen": () => (
      <div className="p-4">
        <Pick label="Easier versions" options={BANK} />
      </div>
    ),
    "200 options, searching": {
      note: "every match listed: 100 drawn, then a line saying how many more",
      height: 500,
      render: () => (
        <Opened query="squat">
          <div className="p-4">
            <Pick label="Easier versions" options={BANK} />
          </div>
        </Opened>
      ),
    },
    "20 chosen": {
      note: "one line: the chips that fit, then +N",
      render: () => (
        <div className="p-4">
          <Pick label="Exercises in this block" options={BANK} initial={TWENTY} />
        </div>
      ),
    },
    "Closed, many chosen": {
      note: "+N for those that don't fit; the x on a chip takes it off",
      render: () => (
        <div className="p-4">
          <Pick
            label="Easier versions"
            options={BANK}
            initial={["e0", "e15", "e30", "e41", "e57", "e63"]}
          />
        </div>
      ),
    },
    "No match": {
      height: 300,
      render: () => (
        <Opened query="zercher">
          <div className="p-4">
            <Pick label="Easier versions" options={BANK} initial={["e5"]} />
          </div>
        </Opened>
      ),
    },
    "Long labels": {
      note: "few options but too long for a row of buttons, so a list",
      render: () => (
        <div className="p-4">
          <Pick label="Send to" options={LONG} initial={["a", "d"]} />
        </div>
      ),
    },
    "Long labels, open": {
      note: "a long label wraps in its row",
      height: 500,
      render: () => (
        <Opened>
          <div className="p-4">
            <Pick
              label="Send to"
              options={[...LONG, ...DAYS.map((d) => ({ ...d, value: `x${d.value}` }))]}
              initial={["a", "b", "d"]}
            />
          </div>
        </Opened>
      ),
    },
    "Open on a wide screen": {
      note: "a popover: search at the top, what was chosen pinned first",
      height: 500,
      widths: [768, 1280],
      render: () => (
        <Opened>
          <div className="p-4">
            <Pick label="Easier versions" options={BANK} initial={["e3", "e47", "e120"]} />
          </div>
        </Opened>
      ),
    },
    "Open on a phone": {
      note: "a sheet from the bottom with Done; rows 44px tall",
      height: 700,
      widths: [320, 390],
      render: () => (
        <Opened>
          <div className="p-4">
            <Pick label="Easier versions" options={BANK} initial={["e3", "e47", "e120"]} />
          </div>
        </Opened>
      ),
    },
    Invalid: () => (
      <div className="p-4">
        <Pick label="Easier versions" options={BANK} invalid />
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Pick label="Easier versions" options={BANK} initial={["e3", "e47"]} disabled />
      </div>
    ),
    "Disabled, few options": () => (
      <div className="p-4">
        <Pick label="Days it runs" options={DAYS} initial={["Mon"]} disabled />
      </div>
    ),
  },
});
