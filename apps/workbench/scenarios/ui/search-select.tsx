import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { SearchSelect, type SearchSelectOption } from "@composable-os/ui/components/search-select";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { definePart } from "../../src/define.ts";

const FIRST = [
  "Jordan",
  "Mia",
  "Liam",
  "Ava",
  "Noah",
  "Isla",
  "Ethan",
  "Zoe",
  "Lucas",
  "Chloe",
  "Harper",
  "Oliver",
  "Ruby",
  "Leo",
  "Sienna",
  "Max",
  "Aria",
  "Kai",
  "Matilda",
  "Jack",
  "Ivy",
  "Hugo",
  "Willow",
  "Finn",
  "Layla",
];
const LAST = [
  "Ellis",
  "Tran",
  "Walker",
  "Kaur",
  "Rossi",
  "Murphy",
  "Chen",
  "Brown",
  "Ali",
  "Smith",
];
const PLANS = ["Unlimited", "3 a week", "Casual pass", "Student", "Paused"];

/** 250 members, each with their plan as the detail. */
const MEMBERS: SearchSelectOption[] = Array.from({ length: 250 }, (_, i) => ({
  value: `m${i}`,
  label: `${FIRST[i % 25]} ${LAST[Math.floor(i / 25)]}`,
  detail: PLANS[i % 5],
  keywords: `member ${4000 + i}`,
}));

const CLASSES: SearchSelectOption[] = [
  { value: "hiit-am", label: "HIIT", detail: "Mon, Wed, Fri · 6:30 am · Alex Moreno" },
  {
    value: "barbell",
    label: "Barbell club: technique, accessory work and a heavy single for the week",
    detail: "Tuesday and Thursday evenings · 7:15 pm · Main floor · Priya Shah",
  },
  { value: "mobility", label: "Mobility", detail: "Sunday · 9:00 am · Studio 2" },
];

/** Opens the select (and types `query` into its search) once it is drawn. */
function Opened({ children, query }: { children: ReactNode; query?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    ref.current?.querySelector<HTMLButtonElement>("[data-slot=search-select]")?.click();
    if (!query) return;
    window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>("[cmdk-input]");
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, query);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, 50);
  }, [query]);
  return <div ref={ref}>{children}</div>;
}

function Member({
  initial = null,
  ...props
}: Partial<React.ComponentProps<typeof SearchSelect>> & { initial?: string | null }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <SearchSelect
      id="ss"
      label="Member"
      options={MEMBERS}
      value={value}
      onValueChange={setValue}
      placeholder="Pick a member"
      {...props}
    />
  );
}

export default definePart({
  name: "SearchSelect",
  source: "packages/ui/src/components/search-select.tsx",
  category: "Form controls",
  scenarios: {
    "Nothing picked": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="ss">Member</FieldLabel>
          <Member />
        </Field>
      </div>
    ),
    "Picked, with its detail": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="ss">Member</FieldLabel>
          <Member initial="m37" />
        </Field>
      </div>
    ),
    "250 options with a pinned group, open": {
      height: 460,
      render: () => (
        <Opened>
          <div className="p-4">
            <Field>
              <FieldLabel htmlFor="ss">Member</FieldLabel>
              <Member
                initial="m3"
                pinned={["m3", "m51", "m128"]}
                pinnedLabel="Booked into this class"
                allowEmpty
                emptyLabel="Nobody yet"
              />
            </Field>
          </div>
        </Opened>
      ),
    },
    "Searching, open": {
      height: 400,
      render: () => (
        <Opened query="mia unlimited">
          <div className="p-4">
            <Member />
          </div>
        </Opened>
      ),
    },
    "No match, open": {
      height: 260,
      render: () => (
        <Opened query="zzyzx">
          <div className="p-4">
            <Member />
          </div>
        </Opened>
      ),
    },
    "Unknown value": {
      note: "a value typed before the field had a list is still shown",
      render: () => (
        <div className="p-4">
          <Field data-invalid="true">
            <FieldLabel htmlFor="ss">Member</FieldLabel>
            <Member initial="Jordan E (old system)" invalid />
            <FieldError>“Jordan E (old system)” isn't a member. Pick the one it is.</FieldError>
          </Field>
        </div>
      ),
    },
    Invalid: () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="ss">Member</FieldLabel>
          <Member invalid />
          <FieldError>Pick who the booking is for.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Member initial="m10" disabled />
      </div>
    ),
    "Long label and detail": {
      note: "label and detail share one line in the button",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="ss">Class</FieldLabel>
            <Member label="Class" options={CLASSES} initial="barbell" />
          </Field>
        </div>
      ),
    },
    "Long detail, open": {
      height: 340,
      render: () => (
        <Opened>
          <div className="p-4">
            <Member label="Class" options={CLASSES} initial="hiit-am" />
          </div>
        </Opened>
      ),
    },
  },
});
