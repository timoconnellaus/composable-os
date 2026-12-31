// "Grading for": the set of levels an event grades people for, which of them, and whether anybody
// may book or only the invited.
import type { GradingDay, LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/** The choice of no levels at all: the event grades nobody. */
const NOTHING = "nothing";

/** Why the event's own rule can't have an invitation beside it. */
const OWN_RULE = {
  any: "levels.ownRuleAny",
  age: "levels.ownRuleAge",
  new: "levels.ownRuleNew",
} as const;

export function ForForm({
  levels,
  eventId,
  grading,
  sets,
  onClose,
  onSaved,
}: {
  levels: Pick<LevelsHooks, "useSetGrading">;
  eventId: string;
  grading: GradingDay["grading"];
  sets: GradingDay["sets"];
  onClose: () => void;
  /** How many were invited at once, on levels that invite by themselves. */
  onSaved: (invited: number) => void;
}) {
  const id = useId();
  const save = levels.useSetGrading();
  const [setId, setSetId] = useState(grading?.set.id ?? sets[0]?.id ?? NOTHING);
  const [levelIds, setLevelIds] = useState<string[]>(grading?.levelIds ?? []);
  const [everybody, setEverybody] = useState(grading?.open ?? false);
  const [failed, setFailed] = useState<string | null>(null);
  const set = sets.find((one) => one.id === setId);
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("levels.gradingFor")}</DialogTitle>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (save.isPending) return;
            setFailed(null);
            save
              .mutateAsync({
                eventId,
                setId: set?.id ?? null,
                levelIds: set ? levelIds : [],
                everybody,
              })
              .then((answer) => {
                if (answer.result === "not_found") setFailed(t("levels.failed"));
                else if (answer.result === "own_rule") {
                  setFailed(t(OWN_RULE[answer.rule]));
                } else onSaved(answer.result === "saved" ? answer.invited : 0);
              })
              .catch(() => setFailed(t("levels.failed")));
          }}
        >
          <Field>
            <FieldLabel>{t("levels.levels")}</FieldLabel>
            <Select
              value={setId}
              onValueChange={(value) => {
                setSetId(value);
                setLevelIds([]);
              }}
            >
              <SelectTrigger size="touch" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sets.map((one) => (
                  <SelectItem key={one.id} value={one.id}>
                    {one.name}
                  </SelectItem>
                ))}
                <SelectItem value={NOTHING}>{t("levels.gradingForNothing")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {set ? (
            <>
              <div className="grid gap-2">
                <p id={id} className="text-sm font-medium">
                  {t("levels.whichLevels")}
                  {levelIds.length ? null : (
                    <span className="font-normal text-muted-foreground">
                      {[" · ", t("levels.anyLevel")].join("")}
                    </span>
                  )}
                </p>
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  size="touch"
                  spacing={2}
                  className="flex-wrap"
                  aria-labelledby={id}
                  value={levelIds}
                  onValueChange={setLevelIds}
                >
                  {set.levels.map((level) => (
                    <ToggleGroupItem key={level.id} value={level.id}>
                      {level.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <SettingSentence
                control="switch"
                before={t("levels.openToAll")}
                switchProps={{ checked: everybody, onCheckedChange: setEverybody }}
              />
            </>
          ) : null}
          {failed ? <FieldError>{failed}</FieldError> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={save.isPending}
              onClick={onClose}
            >
              {t("levels.cancel")}
            </Button>
            <Button type="submit" size="touch" disabled={save.isPending}>
              {t("levels.save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
