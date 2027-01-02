// A class type's own rules (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `type` and
// `type-pick`): only what differs from Class settings, each as its sentence, and "+ Change a rule"
// for the rest. Choosing "as usual" takes a rule away: the class type then follows Class settings.
// Above them, "Who can book" (stage 157; the same mock-up's desk side): who books it, its ages, and
// what somebody needs first.

import type { ScreenLinks } from "@composable-os/client";
import { formatDay, todayIn } from "@composable-os/client";
import {
  ADULT_ANY,
  ADULT_UNDER,
  adultMostWords,
  adultUnderWords,
  type BookingsHooks,
  CLASS_TYPE_RULES,
  type ClassTypeRule,
  choicesOf,
  needsIn,
  needsStored,
  numberOf,
  wayOf,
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
import { AfterLine, FeePick, FeeWarning, NightLine } from "./cancel-rules.tsx";
import {
  CheckInLine,
  GiveAwayLine,
  PerCoachLine,
  SmallClassLine,
  StaffPlacesLine,
  type WordRule,
  YoungLine,
} from "./on-the-day.tsx";
import { RulePick, WordPick } from "./rule-choice.tsx";
import {
  AnswerLine,
  BeforePick,
  beforeWord,
  CancelLine,
  MostWaitingLine,
  type NumberRule,
  OpensAtPick,
  OpensPick,
  PriceLine,
  ReminderLine,
  StopsAt,
  StopsPick,
  WayPick,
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

/** The rules that stand in another's sentence, by that other: added and taken away with it. */
const WITH = {
  nightBeforeMinute: ["nightCutoffMinute"],
  checkInOpensMinutes: ["checkInClosesMinutes"],
  smallClassFewer: ["smallClassMinutes", "smallClassThen"],
  youngUnder: ["youngCoachPlaces"],
  staffPlaces: ["staffPlacesMinutes"],
} as const satisfies Partial<Record<ClassTypeRule, readonly ClassTypeRule[]>>;
type Second = (typeof WITH)[keyof typeof WITH][number];
type Sentence = Exclude<ClassTypeRule, Second>;

const withOf = (name: Sentence): readonly ClassTypeRule[] =>
  name in WITH ? WITH[name as keyof typeof WITH] : [];
const SECOND = new Set<ClassTypeRule>(Object.values(WITH).flat());
const SENTENCES = CLASS_TYPE_RULES.filter((name): name is Sentence => !SECOND.has(name));

function Rule({
  name,
  rule,
  ruleOf,
  then,
  after,
  place,
  lastFee,
  at,
  currency,
}: {
  name: Exclude<Sentence, "waitlistWay">;
  rule: NumberRule;
  /** Another number its sentence holds too: the time the night before, when check-in closes. */
  ruleOf: (name: Second) => NumberRule;
  /** What is done with a class that has too few people. */
  then: WordRule;
  /** The last fee shown, which the warning stands under. */
  lastFee: boolean;
  after: { value: string | null; onPick: (value: string | null) => void };
  /** Whether the adult with a child needs a place: a word too. */
  place: { value: string | null; onPick: (value: string) => void };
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
    case "nightBeforeMinute":
      return <NightLine before={rule} at={ruleOf("nightCutoffMinute")} />;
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
    case "answerMinutes":
      return <AnswerLine rule={rule} before={t("gym.classSettings.waitlist.answerAlone")} />;
    case "promotionMinutes":
      return (
        <>
          <SettingLine>
            <span>{t("gym.classSettings.waitlist.runs")}</span>
            <StopsPick rule={rule} />
          </SettingLine>
          <StopsAt rule={rule} at={at} />
        </>
      );
    case "waitlistMost":
      return <MostWaitingLine rule={rule} />;
    case "reminderMinutes":
      return <ReminderLine rule={rule} at={at} />;
    case "checkInOpensMinutes":
      return (
        <CheckInLine
          at={at}
          rules={{
            checkInOpensMinutes: rule,
            checkInClosesMinutes: ruleOf("checkInClosesMinutes"),
          }}
        />
      );
    case "giveAwayMinutes":
      return <GiveAwayLine own at={at} rules={{ giveAwayMinutes: rule }} />;
    case "smallClassFewer":
      return (
        <SmallClassLine
          own
          at={at}
          then={then}
          rules={{ smallClassFewer: rule, smallClassMinutes: ruleOf("smallClassMinutes") }}
        />
      );
    case "coachPlaces":
      return <PerCoachLine own at={at} rules={{ coachPlaces: rule }} />;
    case "youngUnder":
      return (
        <YoungLine
          at={at}
          rules={{ youngUnder: rule, youngCoachPlaces: ruleOf("youngCoachPlaces") }}
        />
      );
    case "staffPlaces":
      return (
        <StaffPlacesLine
          own
          at={at}
          rules={{ staffPlaces: rule, staffPlacesMinutes: ruleOf("staffPlacesMinutes") }}
        />
      );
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
          <WordPick
            label={t("gym.classType.rule.adultPlace")}
            value={place.value}
            choices={[
              { value: "stays", label: t("gym.adult.rule.justStays") },
              { value: "place", label: t("gym.adult.rule.needsPlace") },
            ]}
            none={t("gym.adult.rule.placeUsual")}
            onPick={place.onPick}
          />
        </SettingLine>
      );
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
  // A choice of words taken away is held as an empty one.
  const has = (name: ClassTypeRule) => (values[name] ?? "") !== "";
  const shown = SENTENCES.filter(
    (name) =>
      has(name) ||
      withOf(name).some(has) ||
      added.includes(name) ||
      [name, ...withOf(name)].some((one) => Object.keys(at.own(one)).length > 0),
  );
  const lastFee = shown.filter((name) => name === "lateFee" || name === "noShowFee").at(-1);
  const left = SENTENCES.filter((name) => !shown.includes(name));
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
  const pick = async (name: ClassTypeRule, value: number | string | null) => {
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
        {shown.map((name) =>
          name === "waitlistWay" ? (
            <SettingLine key={name}>
              <span>{t("gym.classSettings.waitlist.freed")}</span>
              <WayPick
                rule={{
                  value: wayOf(values.waitlistWay),
                  none: t("gym.classSettings.asUsual"),
                  onPick: (value) => void pick(name, value),
                }}
              />
            </SettingLine>
          ) : (
            <Rule
              key={name}
              name={name}
              at={at}
              lastFee={name === lastFee}
              currency={currency.data?.baseCurrency ?? null}
              rule={{
                value: numberOf(values[name]),
                none: t("gym.classSettings.asUsual"),
                onPick: (value) => void pick(name, value),
              }}
              ruleOf={(second) => ({
                value: numberOf(values[second]),
                none: t("gym.classSettings.asUsual"),
                onPick: (value) => void pick(second, value),
              })}
              then={{
                value: typeof values.smallClassThen === "string" ? values.smallClassThen : null,
                none: t("gym.classSettings.asUsual"),
                onPick: (value) => void pick("smallClassThen", value),
              }}
              after={{
                value: typeof values.afterFree === "string" ? values.afterFree || null : null,
                onPick: (value) => void pick("afterFree", value),
              }}
              place={{
                value: typeof values.adultPlace === "string" ? values.adultPlace || null : null,
                onPick: (value) => void pick("adultPlace", value || null),
              }}
            />
          ),
        )}
        {save.error || at.error ? <FieldError>{t("gym.classSettings.notSaved")}</FieldError> : null}
        {left.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="-ml-3 self-start text-primary-ink max-md:h-11">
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
  const booksIt =
    values.turnUp === true
      ? "nobody"
      : values.staffOnly === true
        ? "staff"
        : values.askFirst === true
          ? "ask"
          : "all";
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
            void onChange({
              staffOnly: picked === "staff",
              askFirst: picked === "ask",
              turnUp: picked === "nobody",
            })
          }
        >
          <SelectItem value="all">{t("gym.classType.who.all")}</SelectItem>
          <SelectItem value="staff">{t("gym.classType.who.staff")}</SelectItem>
          <SelectItem value="ask">{t("gym.classType.who.ask")}</SelectItem>
          <SelectItem value="nobody">{t("gym.classType.who.nobody")}</SelectItem>
        </SettingChoice>
      </SettingLine>
      {booksIt === "ask" ? (
        <p className="pb-1.5 text-sm text-muted-foreground">{t("gym.classType.who.askLine")}</p>
      ) : null}
      {booksIt === "nobody" ? (
        <p className="pb-1.5 text-sm text-muted-foreground">{t("gym.classType.who.nobodyLine")}</p>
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
          days={{ today: todayIn(), words: (day) => formatDay(day) }}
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
