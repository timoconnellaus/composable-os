import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { definePart } from "../../src/define.ts";

const COACHES = ["Alex Moreno", "Priya Shah", "Tom Nguyen", "Grace O'Neill"];
const FIRST = ["Jordan", "Mia", "Liam", "Ava", "Noah", "Isla", "Ethan", "Zoe", "Lucas", "Chloe"];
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
const MEMBERS = Array.from({ length: 100 }, (_, i) => ({
  id: `m${i}`,
  name: `${FIRST[i % 10]} ${LAST[Math.floor(i / 10)]}`,
}));
const LONG =
  "Unlimited classes plus open gym, billed fortnightly, with a 12-month minimum term and two free guest passes";

export default definePart({
  name: "Select",
  source: "packages/ui/src/components/select.tsx",
  category: "Form controls",
  scenarios: {
    Placeholder: () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="s-coach">Coach</FieldLabel>
          <Select>
            <SelectTrigger id="s-coach" className="w-full">
              <SelectValue placeholder="Choose a coach" />
            </SelectTrigger>
            <SelectContent>
              {COACHES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
    ),
    "With none chosen": {
      note: "`none`: the words for no choice, first in the list",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="s-none">Assigned to</FieldLabel>
            <Select none="Nobody" defaultValue="">
              <SelectTrigger id="s-none" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COACHES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      ),
    },
    "100 options, open": {
      note: "nothing stops a select from holding 100 members",
      height: 640,
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="s-100">Member</FieldLabel>
            <Select defaultOpen defaultValue="m42">
              <SelectTrigger id="s-100" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MEMBERS.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      ),
    },
    "Groups, open": {
      height: 420,
      render: () => (
        <div className="p-4">
          <Select defaultOpen defaultValue="hiit">
            <SelectTrigger aria-label="Class type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Strength</SelectLabel>
                <SelectItem value="barbell">Barbell club</SelectItem>
                <SelectItem value="kettlebell">Kettlebells</SelectItem>
              </SelectGroup>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Conditioning</SelectLabel>
                <SelectItem value="hiit">HIIT</SelectItem>
                <SelectItem value="rowing">Rowing intervals</SelectItem>
                <SelectItem value="spin" disabled>
                  Spin (no bikes yet)
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      ),
    },
    "Long value": {
      note: "the trigger doesn't wrap: does a long choice push the layout?",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="s-long">Membership</FieldLabel>
            <Select defaultValue="long">
              <SelectTrigger id="s-long">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="long">{LONG}</SelectItem>
                <SelectItem value="casual">Casual, 10-class pass</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
      ),
    },
    "Long option, open": {
      height: 360,
      render: () => (
        <div className="p-4">
          <Select defaultOpen defaultValue="casual">
            <SelectTrigger aria-label="Membership" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="casual">Casual, 10-class pass</SelectItem>
              <SelectItem value="long">{LONG}</SelectItem>
              <SelectItem value="student">Student, three classes a week</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ),
    },
    Invalid: () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="s-bad">Membership</FieldLabel>
          <Select>
            <SelectTrigger id="s-bad" aria-invalid className="w-full">
              <SelectValue placeholder="Choose a membership" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="casual">Casual, 10-class pass</SelectItem>
            </SelectContent>
          </Select>
          <FieldError>Choose a membership before saving.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="flex flex-wrap gap-2 p-4">
        <Select defaultValue="Alex Moreno" disabled>
          <SelectTrigger aria-label="Coach">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Alex Moreno">Alex Moreno</SelectItem>
          </SelectContent>
        </Select>
        <Select defaultValue="Alex Moreno">
          <SelectTrigger aria-label="Coach" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Alex Moreno">Alex Moreno (small)</SelectItem>
          </SelectContent>
        </Select>
      </div>
    ),
  },
});
