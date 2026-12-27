// A class type's own rules (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `type` and
// `type-pick`): only what differs from Class settings, each as its sentence, and "+ Change a rule"
// for the rest. Choosing "as usual" takes a rule away: the class type then follows Class settings.
// Above them, "Who can book" (stage 157; the same mock-up's desk side): who books it, its ages, and
// what somebody needs first.
import type { ScreenLinks } from "@composable-os/client";
import {
  type BookingsHooks,
  CLASS_TYPE_RULES,
  type ClassTypeRule,
  needsIn,
  needsStored,
  numberOf,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { AgesPick } from "../ui-ages-pick/ages-pick.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { type AtLocations, type LocationHooks, RulesAt, useAtLocations } from "./at-locations.tsx";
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

type Hooks = Pick<
  BookingsHooks,
  "useClassType" | "useSaveRecord" | "useCurrency" | "useNeedsChoices"
> &
  LocationHooks;

const closesPick = (rule: NumberRule, label: string) => (
  <>
    <BeforePick
      label={label}
      title={t("gym.classSettings.closes.title")}
      start={t("gym.classSettings.whenStarts")}
      rule={rule}
    />
    {beforeWord(rule.value)}
  </>
);

function Rule({
  name,
  rule,
  at,
  currency,
}: {
  name: ClassTypeRule;
  rule: NumberRule;
  at: AtLocations;
  currency: string | null;
}) {
  switch (name) {
    case "opensDays":
      return (
        <>
          <SettingLine>
            <span>{t("gym.classSettings.opens")}</span>
            <OpensPick label={t("gym.classSettings.opens.label")} most={365} rule={rule} />
            {beforeWord(rule.value)}
          </SettingLine>
          <RulesAt
            at={at}
            label={t("gym.classSettings.opens.title")}
            usual={{ opensDays: rule.value }}
          >
            {({ opensDays }, label) => (
              <>
                <OpensPick label={label} most={365} rule={opensDays} />
                {beforeWord(opensDays.value)}
              </>
            )}
          </RulesAt>
        </>
      );
    case "opensMinute":
      return (
        <>
          <SettingLine>
            <span>{t("gym.classSettings.opens.at")}</span>
            <OpensAtPick rule={rule} same={t("gym.classSettings.asUsual")} />
          </SettingLine>
          <RulesAt
            at={at}
            label={t("gym.classSettings.opens.atLabel")}
            usual={{ opensMinute: rule.value }}
          >
            {({ opensMinute }, label) => (
              <OpensAtPick label={label} rule={opensMinute} same={t("gym.classSettings.asUsual")} />
            )}
          </RulesAt>
        </>
      );
    case "closesMinutes":
      return (
        <>
          <SettingLine>
            <span>{t("gym.classSettings.closes.alone")}</span>
            {closesPick(rule, t("gym.classSettings.closes.label"))}
          </SettingLine>
          <RulesAt
            at={at}
            label={t("gym.classSettings.closes.label")}
            usual={{ closesMinutes: rule.value }}
          >
            {({ closesMinutes }, label) => closesPick(closesMinutes, label)}
          </RulesAt>
        </>
      );
    case "lateMinutes":
      return <CancelLine rule={rule} at={at} />;
    case "promotionMinutes":
      return <WaitlistLine rule={rule} at={at} />;
    case "reminderMinutes":
      return <ReminderLine rule={rule} at={at} />;
    default:
      return <PriceLine rule={rule} at={at} currency={currency} />;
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
  const at = useAtLocations(bookings, { object: "bookings.classtype", id: classTypeId });
  const [added, setAdded] = useState<readonly ClassTypeRule[]>([]);
  const [picked, setPicked] = useState<Record<string, unknown>>({});
  const id = useId();
  if (type.isPending) return <PageSkeleton inPage shape="form" />;
  if (!type.data) return <FieldError>{t("gym.classSettings.notRead")}</FieldError>;
  const values: Record<string, unknown> = { ...type.data.values, ...picked };
  const shown = CLASS_TYPE_RULES.filter(
    (name) =>
      numberOf(values[name]) !== null || added.includes(name) || Object.keys(at.own(name)).length,
  );
  const left = CLASS_TYPE_RULES.filter((name) => !shown.includes(name));
  const store = async (changes: Record<string, unknown>) => {
    try {
      await save.mutateAsync({ object: "bookings.classtype", id: classTypeId, values: changes });
      setPicked((all) => ({ ...all, ...changes }));
      return true;
    } catch {
      // Said under the rules (`save.error`); the sentence keeps what is saved.
      return false;
    }
  };
  const pick = async (name: ClassTypeRule, value: number | null) => {
    if ((await store({ [name]: value })) && value === null) {
      setAdded((all) => all.filter((one) => one !== name));
    }
  };
  return (
    <div className="grid gap-4">
      <WhoCanBook bookings={bookings} values={values} busy={save.isPending} onChange={store} />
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
            at={at}
            currency={currency.data?.baseCurrency ?? null}
            rule={{
              value: numberOf(values[name]),
              none: t("gym.classSettings.asUsual"),
              onPick: (value) => void pick(name, value),
            }}
          />
        ))}
        {save.error || at.error ? <FieldError>{t("gym.classSettings.notSaved")}</FieldError> : null}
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
    </div>
  );
}

/** Who books a class of this type, how old they are, and what they need first. */
function WhoCanBook({
  bookings,
  values,
  busy,
  onChange,
}: {
  bookings: Pick<Hooks, "useNeedsChoices">;
  values: Record<string, unknown>;
  busy: boolean;
  onChange: (changes: Record<string, unknown>) => Promise<boolean>;
}) {
  const choices = bookings.useNeedsChoices();
  const id = useId();
  const from = numberOf(values.agesFrom);
  const to = numberOf(values.agesTo);
  const booksIt = values.staffOnly === true ? "staff" : values.askFirst === true ? "ask" : "all";
  return (
    <Card className="gap-1 px-4.5 py-4 shadow-none" role="group" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">
        {t("gym.classType.who")}
      </h2>
      <SettingLine>
        <span>{t("gym.classType.who.by")}</span>
        <SettingChoice
          aria-label={t("gym.classType.who.label")}
          value={booksIt}
          {...(busy ? { disabled: true } : {})}
          onValueChange={(picked) =>
            void onChange({ staffOnly: picked === "staff", askFirst: picked === "ask" })
          }
        >
          <SelectItem value="all">{t("gym.classType.who.all")}</SelectItem>
          <SelectItem value="staff">{t("gym.classType.who.staff")}</SelectItem>
          <SelectItem value="ask">{t("gym.classType.who.ask")}</SelectItem>
        </SettingChoice>
      </SettingLine>
      {booksIt === "ask" ? (
        <p className="pb-1.5 text-sm text-muted-foreground">{t("gym.classType.who.askLine")}</p>
      ) : null}
      <AgesPick
        className="-ml-3 has-[[role=combobox]]:ml-0"
        value={
          from === null && to === null
            ? null
            : { from, to, in: values.agesIn === "months" ? "months" : "years" }
        }
        disabled={busy}
        onChange={(ages) =>
          void onChange({
            agesFrom: ages?.from ?? null,
            agesTo: ages?.to ?? null,
            agesIn: ages?.in ?? "years",
          })
        }
      />
      {choices.data ? (
        <NeedsPick
          lists={choices.data.lists}
          value={needsIn(values.needs)}
          disabled={busy}
          onChange={(needs) =>
            void onChange({
              needs: needsStored(needs),
            })
          }
        />
      ) : null}
    </Card>
  );
}
