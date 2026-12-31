// Somebody found by name, for a screen that needs one person: two letters, then a press.
import type { LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { useState } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";

export function FindPerson({
  levels,
  onPick,
}: {
  levels: Pick<LevelsHooks, "useFind">;
  onPick: (person: { id: string; name: string }) => void;
}) {
  const [typed, setTyped] = useState("");
  const found = levels.useFind(typed);
  const people = typed.trim().length > 1 ? found.data?.people : undefined;
  return (
    <div className="grid gap-4">
      <Field>
        <FieldLabel>{t("levels.findPerson")}</FieldLabel>
        <Input
          type="search"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </Field>
      <div role="status">
        {people && !people.length ? <p className="text-sm">{t("levels.findNone")}</p> : null}
      </div>
      {people?.length ? (
        <ul className="overflow-hidden rounded-lg border">
          {people.map((person) => (
            <li key={person.id} className="border-t first:border-t-0">
              <ItemButton variant="default" className="rounded-none" onClick={() => onPick(person)}>
                <ItemContent>
                  <ItemTitle>{person.name || t("levels.noName")}</ItemTitle>
                  {person.email ? <ItemDescription>{person.email}</ItemDescription> : null}
                </ItemContent>
              </ItemButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
