// A class type's own rules (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `type` and
// `type-pick`): only what differs from Class settings, each as its sentence, and "+ Change a rule"
// for the rest. Choosing "as usual" takes a rule away: the class type then follows Class settings.
import type { ScreenLinks } from "@composable-os/client";
import {
  type BookingsHooks,
  CLASS_TYPE_RULES,
  type ClassTypeRule,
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
import { AfterLine, FeePick, FeeWarning, NightLine } from "./cancel-rules.tsx";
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

type Hooks = Pick<BookingsHooks, "useClassType" | "useSaveRecord" | "useCurrency">;

/** Each rule's sentence; the night before is one, of two of them. */
type Sentence = Exclude<ClassTypeRule, "nightCutoffMinute">;
const SENTENCES = CLASS_TYPE_RULES.filter((name): name is Sentence => name !== "nightCutoffMinute");

function Rule({
  name,
  rule,
  night,
  after,
  lastFee,
  currency,
}: {
  name: Sentence;
  rule: NumberRule;
  /** The time the night before, which the night before's sentence holds too. */
  night: NumberRule;
  /** The last fee shown, which the warning stands under. */
  lastFee: boolean;
  after: { value: string | null; onPick: (value: string | null) => void };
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
    case "nightBeforeMinute":
      return <NightLine before={rule} at={night} />;
    case "afterFree":
      return (
        <AfterLine
          value={after.value}
          none={t("gym.classSettings.asUsual")}
          onPick={after.onPick}
        />
      );
    case "lateFee":
    case "noShowFee": {
      const words =
        name === "lateFee" ? "gym.classSettings.fee.late" : "gym.classSettings.fee.noShowAlone";
      const label =
        name === "lateFee"
          ? "gym.classSettings.fee.lateLabel"
          : "gym.classSettings.fee.noShowLabel";
      return (
        <>
          <SettingLine>
            <span>{t(words)}</span>
            <FeePick label={t(label)} rule={rule} currency={currency} />
          </SettingLine>
          {lastFee && <FeeWarning />}
        </>
      );
    }
    case "promotionMinutes":
      return <WaitlistLine rule={rule} />;
    case "reminderMinutes":
      return <ReminderLine rule={rule} />;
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
  const [picked, setPicked] = useState<Record<string, number | string | null>>({});
  const id = useId();
  if (type.isPending) return <p aria-busy="true">{t("gym.classSettings.loading")}</p>;
  if (!type.data) return <FieldError>{t("gym.classSettings.notRead")}</FieldError>;
  const values: Record<string, unknown> = { ...type.data.values, ...picked };
  const has = (name: ClassTypeRule) => values[name] !== null && values[name] !== undefined;
  const shown = SENTENCES.filter(
    (name) =>
      has(name) ||
      (name === "nightBeforeMinute" && has("nightCutoffMinute")) ||
      added.includes(name),
  );
  const lastFee = shown.filter((name) => name === "lateFee" || name === "noShowFee").at(-1);
  const left = SENTENCES.filter((name) => !shown.includes(name));
  const pick = async (name: ClassTypeRule, value: number | string | null) => {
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
          lastFee={name === lastFee}
          currency={currency.data?.baseCurrency ?? null}
          rule={{
            value: numberOf(values[name]),
            none: t("gym.classSettings.asUsual"),
            onPick: (value) => void pick(name, value),
          }}
          night={{
            value: numberOf(values.nightCutoffMinute),
            none: t("gym.classSettings.asUsual"),
            onPick: (value) => void pick("nightCutoffMinute", value),
          }}
          after={{
            value: typeof values.afterFree === "string" ? values.afterFree || null : null,
            onPick: (value) => void pick("afterFree", value),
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
