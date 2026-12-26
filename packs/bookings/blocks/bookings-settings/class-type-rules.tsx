// A class type's own rules (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `type` and
// `type-pick`): only what differs from Class settings, each as its sentence, and "+ Change a rule"
// for the rest. Choosing "as usual" takes a rule away: the class type then follows Class settings.
import type { ScreenLinks } from "@composable-os/client";
import {
  ADULT_ANY,
  ADULT_UNDER,
  adultMostWords,
  adultUnderWords,
  type BookingsHooks,
  CLASS_TYPE_RULES,
  type ClassTypeRule,
  choicesOf,
  numberOf,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { RulePick } from "./rule-choice.tsx";
import {
  BeforePick,
  beforeWord,
  CancelLine,
  type NumberRule,
  OpensAtPick,
  OpensPick,
  PriceLine,
  ReminderLine,
  WaitlistLine,
} from "./rule-lines.tsx";

/** The one rule here kept as a word: its place in this list is the number a sentence picks. */
const ADULT_PLACE = ["stays", "place"] as const;
const ruleOf = (name: ClassTypeRule, values: Record<string, unknown>): number | null => {
  if (name !== "adultPlace") return numberOf(values[name]);
  const at = ADULT_PLACE.findIndex((what) => what === values[name]);
  return at < 0 ? null : at;
};

type Hooks = Pick<BookingsHooks, "useClassType" | "useSaveRecord" | "useCurrency">;

function Rule({
  name,
  rule,
  currency,
}: {
  name: ClassTypeRule;
  rule: NumberRule;
  currency: string | null;
}) {
  switch (name) {
    case "opensDays":
      return (
        <SettingLine>
          <span>{t("gym.classSettings.opens")}</span>
          <OpensPick label={t("gym.classSettings.opens.label")} most={365} rule={rule} />
          {beforeWord(rule.value)}
        </SettingLine>
      );
    case "opensMinute":
      return (
        <SettingLine>
          <span>{t("gym.classSettings.opens.at")}</span>
          <OpensAtPick rule={rule} same={t("gym.classSettings.asUsual")} />
        </SettingLine>
      );
    case "closesMinutes":
      return (
        <SettingLine>
          <span>{t("gym.classSettings.closes.alone")}</span>
          <BeforePick
            label={t("gym.classSettings.closes.label")}
            title={t("gym.classSettings.closes.title")}
            start={t("gym.classSettings.whenStarts")}
            rule={rule}
          />
          {beforeWord(rule.value)}
        </SettingLine>
      );
    case "lateMinutes":
      return <CancelLine rule={rule} />;
    case "promotionMinutes":
      return <WaitlistLine rule={rule} />;
    case "reminderMinutes":
      return <ReminderLine rule={rule} />;
    case "adultUnder":
      return (
        <SettingLine>
          <span>{t("gym.adult.rule.under")}</span>
          <RulePick
            label={t("gym.classType.rule.adultUnder")}
            value={rule.value}
            choices={choicesOf([0, ...ADULT_UNDER], rule.value, adultUnderWords)}
            none={t("gym.adult.rule.usualAge")}
            noneLast
            onPick={rule.onPick}
          />
          <span>{t("gym.adult.rule.underAfter")}</span>
        </SettingLine>
      );
    case "adultMost":
      return (
        <SettingLine>
          <span>{t("gym.adult.rule.most")}</span>
          <RulePick
            label={t("gym.classType.rule.adultMost")}
            value={rule.value}
            choices={choicesOf([1, 2, 3, 4, ADULT_ANY], rule.value, adultMostWords)}
            none={t("gym.adult.rule.usualMost")}
            noneLast
            onPick={rule.onPick}
          />
          <span>{t("gym.adult.rule.mostAfter")}</span>
        </SettingLine>
      );
    case "adultPlace":
      return (
        <SettingLine>
          <span>{t("gym.adult.rule.place")}</span>
          <RulePick
            label={t("gym.classType.rule.adultPlace")}
            value={rule.value}
            choices={ADULT_PLACE.map((what, i) => ({
              value: String(i),
              label: t(what === "place" ? "gym.adult.rule.needsPlace" : "gym.adult.rule.justStays"),
            }))}
            none={t("gym.adult.rule.placeUsual")}
            noneLast
            onPick={rule.onPick}
          />
        </SettingLine>
      );
    default:
      return <PriceLine rule={rule} currency={currency} />;
  }
}

export function ClassTypeRules({
  bookings,
  classTypeId,
}: {
  bookings: Hooks;
  classTypeId?: string;
  links?: ScreenLinks;
}) {
  if (!classTypeId) return null;
  return <Rules bookings={bookings} classTypeId={classTypeId} />;
}

function Rules({ bookings, classTypeId }: { bookings: Hooks; classTypeId: string }) {
  const type = bookings.useClassType(classTypeId);
  const save = bookings.useSaveRecord();
  const currency = bookings.useCurrency();
  const [added, setAdded] = useState<readonly ClassTypeRule[]>([]);
  const [picked, setPicked] = useState<Record<string, string | number | null>>({});
  const id = useId();
  if (type.isPending) return <p aria-busy="true">{t("gym.classSettings.loading")}</p>;
  if (!type.data) return <FieldError>{t("gym.classSettings.notRead")}</FieldError>;
  const values: Record<string, unknown> = { ...type.data.values, ...picked };
  const shown = CLASS_TYPE_RULES.filter(
    (name) => ruleOf(name, values) !== null || added.includes(name),
  );
  const left = CLASS_TYPE_RULES.filter((name) => !shown.includes(name));
  const pick = async (name: ClassTypeRule, picked: number | null) => {
    const value = name === "adultPlace" ? (ADULT_PLACE[picked ?? -1] ?? null) : picked;
    try {
      await save.mutateAsync({
        object: "bookings.classtype",
        id: classTypeId,
        values: { [name]: value },
      });
      setPicked((all) => ({ ...all, [name]: value }));
      if (value === null) setAdded((all) => all.filter((one) => one !== name));
    } catch {
      // Said under the rules (`save.error`); the sentence keeps what is saved.
    }
  };
  return (
    <Card className="gap-1 px-4.5 py-4 shadow-none" role="group" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">
        {t("gym.classType.different")}
      </h2>
      {shown.length === 0 && (
        <p className="py-1.5 text-sm text-muted-foreground">{t("gym.classType.usual")}</p>
      )}
      {shown.map((name) => (
        <Rule
          key={name}
          name={name}
          currency={currency.data?.baseCurrency ?? null}
          rule={{
            value: ruleOf(name, values),
            none: t("gym.classSettings.asUsual"),
            onPick: (value) => void pick(name, value),
          }}
        />
      ))}
      {save.error ? <FieldError>{t("gym.classSettings.notSaved")}</FieldError> : null}
      {left.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="-ml-3 self-start text-primary max-md:h-11">
              <PlusIcon />
              {t("gym.classType.change")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {left.map((name) => (
              <DropdownMenuItem
                key={name}
                className="max-md:min-h-11"
                onSelect={() => setAdded((all) => [...all, name])}
              >
                {t(`gym.classType.rule.${name}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </Card>
  );
}
