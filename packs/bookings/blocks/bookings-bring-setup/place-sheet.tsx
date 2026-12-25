// What one class type, one to one or room asks for: the things people need, and what is good to
// know before it, a line each, some with a time ("No shaving" in the 12 hours before).
import {
  type BookingsHooks,
  type BringSetup,
  type KnowLine,
  knowLineWords,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError, FieldTitle, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice } from "../ui-setting-sentence/setting-sentence.tsx";
import { type Done, Numbers, notSaved, withBlank } from "./rule-sheet.tsx";

type Place = BringSetup["places"][number];
type Unit = NonNullable<KnowLine["unit"]>;
const UNITS: readonly Unit[] = ["minutes", "hours", "days", "weeks"];
/** As many as the host keeps for one class. */
const MOST = 20;

interface DraftLine {
  key: string;
  text: string;
  when: "none" | "before" | "early";
  amount: string;
  unit: Unit;
}

let made = 0;
const lineOf = (line?: KnowLine): DraftLine => ({
  key: `line-${++made}`,
  text: line?.text ?? "",
  when: line?.when ?? "none",
  amount: line?.amount ? String(line.amount) : "",
  unit: line?.unit ?? "minutes",
});

/** A line as it is kept; null for one with nothing written. */
function kept({ text, when, amount, unit }: DraftLine): KnowLine | null {
  if (!text.trim()) return null;
  return when === "none"
    ? { text: text.trim() }
    : { text: text.trim(), when, amount: Number(amount), unit };
}

export function PlaceSheet({
  bookings,
  setup,
  place,
  onClose,
  onDone,
}: {
  bookings: Pick<BookingsHooks, "useBringSave">;
  setup: BringSetup;
  place: Place;
  onClose: () => void;
  onDone: Done;
}) {
  const save = bookings.useBringSave();
  const [gearIds, setGearIds] = useState(place.gearIds);
  const [lines, setLines] = useState<DraftLine[]>(() => place.know.map((l) => lineOf(l)));
  const [problem, setProblem] = useState<string | null>(null);
  const form = useId();
  const at = (key: string, values: Partial<DraftLine>) => {
    setProblem(null);
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...values } : l)));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const know = lines.flatMap((l) => kept(l) ?? []);
    if (know.some((l) => l.when && !(Number.isInteger(l.amount) && (l.amount ?? 0) > 0))) {
      setProblem(t("gym.bring.badTime"));
      return;
    }
    const one = { kind: place.kind, id: place.id };
    try {
      await save.mutateAsync({ ...one, gearIds, know: { lines: know } });
      onDone(t("gym.setUp.saved"), () =>
        save.mutateAsync({ ...one, gearIds: place.gearIds, know: { lines: place.know } }),
      );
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
      title={place.name}
      description={t("gym.bring.placesSays")}
      footer={
        <Button type="submit" form={form} size="touch" disabled={save.isPending}>
          {t("gym.setUp.save")}
        </Button>
      }
    >
      <Form id={form} className="grid gap-6" onSubmit={submit}>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <div className="grid gap-2">
          <FieldTitle>{t("gym.bring.gear")}</FieldTitle>
          {setup.gear.length ? (
            <Picker
              label={t("gym.bring.gear")}
              options={setup.gear.map((g) => ({ value: g.id, label: g.name }))}
              value={gearIds}
              onValueChange={setGearIds}
            />
          ) : (
            <p className="text-muted-foreground text-sm">{t("gym.bring.noGearYet")}</p>
          )}
        </div>
        <div className="grid gap-3">
          <FieldTitle>{t("gym.classes.goodToKnow")}</FieldTitle>
          {lines.map((line, i) => {
            const nth = i + 1;
            const reads = kept(line);
            return (
              <div key={line.key} className="grid gap-2 rounded-md border p-3">
                <div className="flex items-center gap-2">
                  <Input
                    className="max-md:h-11"
                    aria-label={t("gym.bring.line", { nth })}
                    placeholder={t("gym.bring.lineExample")}
                    maxLength={140}
                    value={line.text}
                    onChange={(e) => at(line.key, { text: e.target.value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:size-11"
                    aria-label={t("gym.bring.removeLine", { nth })}
                    onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                  >
                    <XIcon aria-hidden />
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {line.when === "none" ? null : (
                    <>
                      <Input
                        className="w-20 max-md:h-11"
                        inputMode="numeric"
                        aria-label={t("gym.bring.lineAmount", { nth })}
                        value={line.amount}
                        onChange={(e) => at(line.key, { amount: e.target.value })}
                      />
                      <SettingChoice
                        aria-label={t("gym.bring.lineUnit", { nth })}
                        value={line.unit}
                        onValueChange={(unit) => at(line.key, { unit: unit as Unit })}
                      >
                        {UNITS.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {t(`gym.bring.unit.${unit}`)}
                          </SelectItem>
                        ))}
                      </SettingChoice>
                    </>
                  )}
                  <SettingChoice
                    aria-label={t("gym.bring.lineTime", { nth })}
                    value={line.when}
                    onValueChange={(when) => at(line.key, { when: when as DraftLine["when"] })}
                  >
                    <SelectItem value="none">{t("gym.bring.noTime")}</SelectItem>
                    <SelectItem value="before">{t("gym.bring.timeBefore")}</SelectItem>
                    <SelectItem value="early">{t("gym.bring.timeEarly")}</SelectItem>
                  </SettingChoice>
                </div>
                {reads?.when && Number(reads.amount) > 0 ? (
                  <p className="text-muted-foreground text-sm">
                    {t("gym.bring.reads", { words: knowLineWords(reads) })}
                  </p>
                ) : null}
              </div>
            );
          })}
          {lines.length < MOST ? (
            <Button
              type="button"
              variant="ghost"
              className="-ml-3 w-fit text-primary-ink max-md:h-11"
              onClick={() => setLines((all) => [...all, lineOf()])}
            >
              <PlusIcon aria-hidden />
              {t("gym.bring.addLine")}
            </Button>
          ) : null}
          {lines.length ? (
            <Numbers
              numbers={setup.numbers}
              onAdd={(blank) => {
                const last = lines[lines.length - 1];
                if (last) at(last.key, { text: withBlank(last.text, blank) });
              }}
            />
          ) : null}
        </div>
      </Form>
    </ItemSheet>
  );
}
