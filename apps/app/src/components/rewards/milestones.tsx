// Milestones in Settings, Rewards (stage 189): each count of visits or years, what it gives and
// whether it is a shout-out, and adding one.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "@composable-os/ui/components/setting-sentence";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { fromMajorInput } from "#/lib/money";
import {
  counted,
  type Milestone,
  milestoneGives,
  milestoneName,
  newId,
  type PartProps,
} from "./words";

const MOST = 40;
const MONTHS = [1, 2, 3, 6, 12];

export function Milestones({ now, locked, save, say }: PartProps & { say: (w: string) => string }) {
  const [adding, setAdding] = useState(false);
  const { milestones } = now;
  const sorted = [...milestones].sort((a, b) => a.unit.localeCompare(b.unit) * -1 || a.at - b.at);
  return (
    <RecordSection
      label="Milestones"
      content={
        <>
          <SettingSentence
            control="switch"
            before="Mark a milestone when it's reached"
            hasAfter={false}
            hasSays
            says="They get a message. It counts from the day you turn this on: nobody gets one for a milestone they've passed."
            checked={now.milestonesOn}
            switchProps={{
              checked: now.milestonesOn,
              disabled: locked,
              onCheckedChange: (milestonesOn) => void save({ milestonesOn }),
            }}
          />
          {sorted.length ? (
            <ul className="w-full divide-y rounded-lg border">
              {sorted.map((one) => (
                <li key={one.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{milestoneName(one)}</p>
                    <p className="break-words text-muted-foreground">
                      {milestoneGives(one, now.currency)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:size-11"
                    disabled={locked}
                    aria-label={`Remove ${milestoneName(one)}`}
                    onClick={() =>
                      void save(
                        { milestones: milestones.filter((m) => m.id !== one.id) },
                        { milestones },
                      )
                    }
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {adding ? (
            <AddMilestone
              now={now}
              locked={locked}
              onCancel={() => setAdding(false)}
              onAdd={async (one) => {
                if (await save({ milestones: [...milestones, one] })) setAdding(false);
              }}
            />
          ) : milestones.length < MOST ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start max-md:h-11"
              disabled={locked}
              onClick={() => setAdding(true)}
            >
              <PlusIcon />
              Add a milestone
            </Button>
          ) : null}
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            {say(
              "A shout-out only goes up for a {term:customer} who said yes to them in What others see. Nobody under 18 is named.",
            )}
          </p>
        </>
      }
    />
  );
}

type What = Milestone["give"]["what"];
const GIVES: Record<What, string> = {
  nothing: "nothing more",
  credit: "credit",
  visit: "a visit to give a friend",
  words: "a gift you hand over",
};

function AddMilestone({
  now,
  locked,
  onAdd,
  onCancel,
}: {
  now: PartProps["now"];
  locked: boolean;
  onAdd: (one: Milestone) => Promise<void>;
  onCancel: () => void;
}) {
  const [at, setAt] = useState("");
  const [unit, setUnit] = useState<Milestone["unit"]>("visits");
  const [shoutOut, setShoutOut] = useState(true);
  const [what, setWhat] = useState<What>("nothing");
  const [amount, setAmount] = useState("");
  const [months, setMonths] = useState(3);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function add() {
    const count = Number(at);
    if (!Number.isInteger(count) || count < 1 || count > 10_000) {
      return setProblem("Write how many as a whole number, like 200");
    }
    if (now.milestones.some((m) => m.unit === unit && m.at === count)) {
      return setProblem(`You have ${milestoneName({ unit, at: count })} already`);
    }
    let give: Milestone["give"];
    if (what === "credit") {
      const minor = now.currency ? fromMajorInput(amount, now.currency) : null;
      if (!minor) return setProblem("Write an amount, like 25");
      give = { what, amount: minor, months };
    } else {
      give = what === "words" ? { what, words: words.trim() } : { what };
    }
    void onAdd({ id: newId(now.milestones, `${unit}-${count}`), unit, at: count, shoutOut, give });
  }
  const clear = () => setProblem(null);
  return (
    <Form
      className="grid w-full gap-4 rounded-lg border p-4"
      aria-label="Add a milestone"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Field need="required" missing="Write how many" className="w-28 gap-2">
          <FieldLabel htmlFor="milestone-at">After</FieldLabel>
          <Input
            id="milestone-at"
            inputMode="numeric"
            autoComplete="off"
            className="max-md:h-11"
            value={at}
            onChange={(event) => {
              setAt(event.target.value);
              clear();
            }}
          />
        </Field>
        <SettingChoice
          aria-label="Visits or years"
          value={unit}
          onValueChange={(v) => {
            setUnit(v as Milestone["unit"]);
            clear();
          }}
        >
          <SelectItem value="visits">visits</SelectItem>
          <SelectItem value="years">years</SelectItem>
        </SettingChoice>
      </div>
      <SettingSentence
        control="switch"
        before="A shout-out on Home"
        hasAfter={false}
        checked={shoutOut}
        switchProps={{ checked: shoutOut, onCheckedChange: setShoutOut }}
      />
      <SettingLine>
        <span>They also get</span>
        <SettingChoice
          aria-label="What they also get"
          value={what}
          onValueChange={(v) => {
            setWhat(v as What);
            clear();
          }}
        >
          {(Object.keys(GIVES) as What[]).map((key) => (
            <SelectItem
              key={key}
              value={key}
              disabled={(key === "credit" && !now.currency) || (key === "visit" && !now.visit.pass)}
            >
              {GIVES[key]}
            </SelectItem>
          ))}
        </SettingChoice>
        {what === "credit" ? (
          <>
            <span>to use in</span>
            <SettingChoice
              aria-label="How long they have to use it"
              value={String(months)}
              shown={counted(months, "month")}
              onValueChange={(v) => setMonths(Number(v))}
            >
              {MONTHS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {counted(n, "month")}
                </SelectItem>
              ))}
            </SettingChoice>
          </>
        ) : null}
      </SettingLine>
      {what === "credit" ? (
        <Field need="required" missing="Write an amount" className="gap-2">
          <FieldLabel htmlFor="milestone-amount">{`Amount (${now.currency})`}</FieldLabel>
          <Input
            id="milestone-amount"
            inputMode="decimal"
            autoComplete="off"
            className="max-md:h-11 sm:w-36"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              clear();
            }}
          />
        </Field>
      ) : null}
      {what === "words" ? (
        <Field need="required" missing="Say what they get" className="gap-2">
          <FieldLabel htmlFor="milestone-words">The gift, as they read it</FieldLabel>
          <Input
            id="milestone-words"
            maxLength={80}
            autoComplete="off"
            placeholder="A T-shirt"
            className="max-md:h-11"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        </Field>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="max-md:h-11" disabled={locked}>
          Add
        </Button>
      </div>
    </Form>
  );
}
