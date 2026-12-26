// What a health answer holds, as part of a sentence: "and it stops [everything]", or only the
// classes, one to ones and rooms picked (stage 177). Empty is everything, the door too.

import { Picker } from "@composable-os/ui/components/picker";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { useState } from "react";

export interface Thing {
  object: string;
  id: string;
}
export interface ThingChoice {
  object: string;
  label: string;
  items: { id: string; title: string }[];
}

const keyOf = (thing: Thing) => `${thing.object}/${thing.id}`;
const thingOf = (key: string): Thing => {
  const at = key.indexOf("/");
  return { object: key.slice(0, at), id: key.slice(at + 1) };
};

export function HealthThings({
  before,
  label,
  choices,
  value,
  onChange,
  disabled = false,
}: {
  before: string;
  /** What is picked, for a screen reader. */
  label: string;
  choices: ThingChoice[];
  value: Thing[];
  onChange: (only: Thing[]) => void;
  disabled?: boolean;
}) {
  // "Only these", before the first is picked: nothing is said to the host until one is.
  const [picking, setPicking] = useState(false);
  const options = choices.flatMap((choice) =>
    choice.items.map((item) => ({ value: `${choice.object}/${item.id}`, label: item.title })),
  );
  if (!options.length) return null;
  const some = picking || value.length > 0;
  return (
    <div className="grid gap-1.5">
      <SettingSentence
        before={before}
        value={some ? "only these" : "everything, the door too"}
        hasAfter={false}
        selectTriggerProps={{
          value: some ? "some" : "all",
          disabled,
          "aria-label": label,
          onValueChange: (next) => {
            setPicking(next === "some");
            if (next === "all" && value.length) onChange([]);
          },
        }}
        selectTriggerChildren={
          <>
            <SelectItem value="all">everything, the door too</SelectItem>
            <SelectItem value="some">only these</SelectItem>
          </>
        }
      />
      {some ? (
        <fieldset disabled={disabled} className="min-w-0">
          <Picker
            label={label}
            options={options}
            value={value.map(keyOf)}
            onValueChange={(keys) => {
              // The last one taken off is not "everything": that is chosen in the sentence.
              if (keys.length) onChange(keys.map(thingOf));
            }}
          />
        </fieldset>
      ) : null}
    </div>
  );
}
