// One house rule: its line, a sentence more, and where it shows. A number of the business's own
// settings is put in by its name, so it changes with the setting (ADR 2392).
import type { BookingsHooks, BringSetup } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { SelectGroup, SelectItem, SelectLabel } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export type DraftRule = Omit<BringSetup["rules"][number], "id"> & { id?: string };
const EVERYWHERE = "everywhere";

/** Where a rule shows, as one choice: everywhere, one room or one class type. */
export const whereOf = (rule: Pick<DraftRule, "roomId" | "classTypeId">) =>
  rule.roomId
    ? `room:${rule.roomId}`
    : rule.classTypeId
      ? `classType:${rule.classTypeId}`
      : EVERYWHERE;

export const placeOf = (where: string) => {
  const [kind, id = null] = where.split(":");
  return {
    roomId: kind === "room" ? id : null,
    classTypeId: kind === "classType" ? id : null,
  };
};

/** The choices of where a rule shows. */
export function WhereItems({ places }: { places: BringSetup["places"] }) {
  return (
    <>
      <SelectItem value={EVERYWHERE}>{t("gym.bring.everywhere")}</SelectItem>
      {(["room", "classType"] as const).map((kind) => {
        const those = places.filter((p) => p.kind === kind);
        return those.length ? (
          <SelectGroup key={kind}>
            <SelectLabel>{t(`gym.bring.kind.${kind}`)}</SelectLabel>
            {those.map((p) => (
              <SelectItem key={p.id} value={`${kind}:${p.id}`}>
                {p.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ) : null;
      })}
    </>
  );
}

/** Saved or removed, in words, and what puts it back. */
export type Done = (words: string, undo?: () => Promise<unknown>) => void;

/** The words a failed save is said in: the host's own when it says what is wrong. */
export function notSaved(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  return code === "invalid_input" && message ? message : t("gym.setUp.notSaved");
}

/** The numbers its words may state, each a press to put in: "free cancel time (4 hours)". */
export function Numbers({
  numbers,
  onAdd,
}: {
  numbers: BringSetup["numbers"];
  onAdd: (blank: string) => void;
}) {
  if (!numbers.length) return null;
  return (
    <div className="grid gap-2 text-sm">
      <p className="text-muted-foreground">{t("gym.bring.numbersSay")}</p>
      <ul className="flex flex-wrap gap-2" aria-label={t("gym.bring.numbers")}>
        {numbers.map((n) => (
          <li key={n.name}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-8 whitespace-normal font-normal max-md:min-h-11"
              onClick={() => onAdd(`{${n.name}}`)}
            >
              {t("gym.bring.numberNow", { name: n.name, words: n.words })}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Words with a blank put on the end of them. */
export const withBlank = (words: string, blank: string) =>
  words && !words.endsWith(" ") ? `${words} ${blank}` : `${words}${blank}`;

export function RuleSheet({
  bookings,
  setup,
  start,
  onClose,
  onDone,
}: {
  bookings: Pick<BookingsHooks, "useHouseRulesSave" | "useBringRemove">;
  setup: BringSetup;
  start: DraftRule;
  onClose: () => void;
  onDone: Done;
}) {
  const save = bookings.useHouseRulesSave();
  const remove = bookings.useBringRemove();
  const [draft, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useId();
  const more = useId();
  const busy = save.isPending || remove.isPending;
  const change = (values: Partial<DraftRule>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...values }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const rule = draft.rule.trim();
    if (!rule) {
      setProblem(t("gym.bring.ruleMissing"));
      return;
    }
    try {
      const { ids } = await save.mutateAsync({
        rules: [{ ...draft, rule, more: draft.more?.trim() || null }],
      });
      const [id] = ids;
      onDone(
        t(start.id ? "gym.setUp.saved" : "gym.bring.ruleAdded"),
        start.id
          ? () => save.mutateAsync({ rules: [start] })
          : id
            ? () => remove.mutateAsync({ ruleId: id })
            : undefined,
      );
    } catch (error) {
      setProblem(notSaved(error));
    }
  }

  async function takeAway(id: string) {
    try {
      await remove.mutateAsync({ ruleId: id });
      const { id: _gone, ...again } = start;
      onDone(t("gym.bring.ruleRemoved"), () => save.mutateAsync({ rules: [again] }));
    } catch (error) {
      setProblem(notSaved(error));
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(start.id ? "gym.bring.rule" : "gym.bring.newRule")}
      footer={
        <>
          <Button type="submit" form={form} size="touch" disabled={busy}>
            {t("gym.setUp.save")}
          </Button>
          {start.id ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="text-destructive"
              disabled={busy}
              onClick={() => start.id && void takeAway(start.id)}
            >
              {t("gym.bring.remove")}
            </Button>
          ) : null}
        </>
      }
    >
      <Form id={form} className="grid gap-5" onSubmit={submit}>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Field need="required" missing={t("gym.bring.ruleMissing")}>
          <FieldLabel htmlFor={`${form}-rule`}>{t("gym.bring.rule")}</FieldLabel>
          <Input
            id={`${form}-rule`}
            className="max-md:h-11"
            maxLength={140}
            value={draft.rule}
            onChange={(e) => change({ rule: e.target.value })}
          />
        </Field>
        <Field need="optional">
          <FieldLabel htmlFor={more}>{t("gym.bring.more")}</FieldLabel>
          <Textarea
            id={more}
            maxLength={300}
            value={draft.more ?? ""}
            onChange={(e) => change({ more: e.target.value })}
          />
        </Field>
        <SettingLine>
          <span>{t("gym.bring.shows")}</span>
          <SettingChoice
            aria-label={t("gym.bring.shows")}
            value={whereOf(draft)}
            onValueChange={(where) => change(placeOf(where))}
          >
            <WhereItems places={setup.places} />
          </SettingChoice>
        </SettingLine>
        <Numbers
          numbers={setup.numbers}
          onAdd={(blank) => change({ rule: withBlank(draft.rule, blank) })}
        />
      </Form>
    </ItemSheet>
  );
}
