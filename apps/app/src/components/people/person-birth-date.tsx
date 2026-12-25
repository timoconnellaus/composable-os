// A person's date of birth on their page (stage 144): the date and their age, or "No date of
// birth" with a way to add it. Shown where something here can have ages, or one is held. The date
// is read by a person who may see them and nobody else (`person.birthDate.get`); the change is
// recorded without it.
import { formatDay } from "@composable-os/client";
import { BirthDate } from "@composable-os/ui/components/birth-date";
import { Button } from "@composable-os/ui/components/button";
import { Form } from "@composable-os/ui/components/field";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { Item } from "../record/details-parts.tsx";

export function PersonBirthDate({ personId, readOnly }: { personId: string; readOnly?: boolean }) {
  const held = useOp("person.birthDate.get", { personId });
  const settings = useOp("ages.settings", {});
  const save = useOpMutation("person.birthDate.set", {
    invalidates: ["person.", "agreement.", "ages."],
  });
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  if (!held.data) return null;
  const { birthDate, age } = held.data;
  if (!birthDate && !settings.data?.things.length) return null;
  async function put(next: string | null) {
    try {
      await save.mutateAsync({ personId, birthDate: next });
      setEditing(false);
      toast.success(next ? "Date of birth saved" : "Date of birth removed");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  if (editing) {
    return (
      <Item label="Date of birth">
        <Form
          className="grid gap-2 pt-1"
          aria-label="Date of birth"
          onSubmit={(event) => {
            event.preventDefault();
            if (date) void put(date);
          }}
        >
          <BirthDate defaultValue={birthDate} onChange={setDate} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={!date || save.isPending}>
              Save
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            {birthDate ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => void put(null)}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </Form>
      </Item>
    );
  }
  return (
    <Item label="Date of birth">
      <span className="flex flex-wrap items-center gap-x-2">
        {birthDate ? (
          <span>{`${formatDay(birthDate)} · ${age} ${age === 1 ? "year" : "years"} old`}</span>
        ) : (
          <span className="text-muted-foreground">No date of birth</span>
        )}
        {readOnly ? null : (
          <Button
            size="inline"
            variant="link"
            aria-label={birthDate ? "Change date of birth" : "Add date of birth"}
            onClick={() => {
              setDate(birthDate);
              setEditing(true);
            }}
          >
            {birthDate ? "Change" : "Add"}
          </Button>
        )}
      </span>
    </Item>
  );
}
