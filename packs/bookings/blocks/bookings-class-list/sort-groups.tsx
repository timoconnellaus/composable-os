// Sorting who is here into lanes or groups, for one class only (stage 173): pick people, then press
// a group, or make a new one. Drawn over the list, which shows each group under its name.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Picker } from "../ui-picker/picker.tsx";

export function SortGroups({
  bookings,
  classId,
  people,
  onChanged,
  onDone,
}: {
  bookings: Pick<BookingsHooks, "useSetGroup">;
  classId: string;
  /** Who is on the list, each by their booking. */
  people: readonly { id: string; name: string; group?: string | null }[];
  onChanged: () => void;
  onDone: () => void;
}) {
  const set = bookings.useSetGroup();
  const id = useId();
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const groups = [...new Set(people.flatMap((one) => (one.group ? [one.group] : [])))].sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  );
  const put = async (group: string | null) => {
    if (!picked.length) return;
    setProblem(false);
    try {
      await set.mutateAsync({ classId, bookingIds: picked, group });
      setPicked([]);
      setName(null);
      onChanged();
    } catch {
      setProblem(true);
    }
  };
  const stuck = set.isPending || !picked.length;
  return (
    <section
      aria-label={t("gym.roll.groups")}
      className="flex flex-col gap-3 self-stretch rounded-md border border-border p-3"
    >
      <p className="text-sm">{t("gym.roll.groupsLine")}</p>
      <Picker
        label={t("gym.roll.groupsLine")}
        options={people.map((one) => ({ value: one.id, label: one.name }))}
        value={picked}
        onValueChange={setPicked}
      />
      <div className="flex flex-wrap gap-2">
        {groups.map((group) => (
          <Button
            key={group}
            type="button"
            variant="outline"
            size="touch"
            disabled={stuck}
            onClick={() => void put(group)}
          >
            {group}
          </Button>
        ))}
        {name === null ? (
          <Button
            type="button"
            variant="outline"
            size="touch"
            disabled={stuck}
            onClick={() => setName(t("gym.roll.group", { number: groups.length + 1 }))}
          >
            <PlusIcon />
            {t("gym.roll.newGroup")}
          </Button>
        ) : null}
        {groups.length ? (
          <Button
            type="button"
            variant="ghost"
            size="touch"
            disabled={stuck}
            onClick={() => void put(null)}
          >
            {t("gym.roll.noGroup")}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="touch" className="ml-auto" onClick={onDone}>
          {t("gym.roll.done")}
        </Button>
      </div>
      {name !== null ? (
        <Form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void put(name.trim() || null);
          }}
        >
          <Field className="grid flex-1 gap-1.5">
            <FieldLabel htmlFor={`${id}-name`}>{t("gym.roll.groupName")}</FieldLabel>
            <Input
              id={`${id}-name`}
              autoFocus
              autoComplete="off"
              maxLength={40}
              className="max-md:h-11"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button type="submit" size="touch" disabled={stuck || !name.trim()}>
            {t("gym.roll.add")}
          </Button>
        </Form>
      ) : null}
      {problem ? <FieldError>{t("gym.roll.notDone")}</FieldError> : null}
    </section>
  );
}
