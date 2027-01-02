// Class settings (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `set`): how classes
// are booked, as sentences in the order they happen: Booking, Cancelling, Waitlist, On the day. A
// choice is saved as it is picked, and the panel beside them shows what a member sees with the
// rules as they are. What few businesses use is behind a "+". The host checks every value and
// works out every window and limit; nothing here decides either.
//
// A section is one entry of SECTIONS: another part of Bookings adds its own there.
import { formatMajor, type ScreenLinks } from "@composable-os/client";
import {
  type BookingSettings,
  type BookingsHooks,
  choicesOf,
  DROP_FREE_MINUTES,
  daysWords,
  freeOnesOf,
  type MakeUpClassType,
  makeUpClassTypes,
  minutesWords,
  minuteWords,
  numberOf,
  OPENS_AT,
  type PlanWindow,
  planWindows,
  previewOf,
  type SettingChanges,
  todayIn,
  viewerTimeZone,
  wayOf,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { type ComponentType, type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SettingLine, SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { type AtLocations, type LocationHooks, RulesAt, useAtLocations } from "./at-locations.tsx";
import {
  AfterLine,
  FeeLines,
  FreeOnesLine,
  NightLine,
  NotTheirsLine,
  PerClassLine,
  TooManyLines,
} from "./cancel-rules.tsx";
import { FreeClassRules } from "./free-class-rules.tsx";
import { MakeUpRules, type MakeUpRulesProps } from "./make-up-rules.tsx";
import {
  CheckInLine,
  GiveAwayLine,
  PerCoachLine,
  SmallClassLine,
  StaffPlacesLine,
} from "./on-the-day.tsx";
import { RulePick, WordPick } from "./rule-choice.tsx";
import {
  AnswerLine,
  BeforePick,
  beforeWord,
  CancelLine,
  MostWaitingLine,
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
  | "useSettings"
  | "useSaveSettings"
  | "usePlans"
  | "usePassTypes"
  | "useFirstClassType"
  | "useSaveRecord"
  | "useCurrency"
  | "useClassTypes"
  | "useTerms"
> &
  LocationHooks;

/** What a section is given: the settings as they are, the plans on sale, and how to save. */
export interface SectionProps {
  values: BookingSettings;
  save: (values: SettingChanges) => void;
  plans: PlanWindow[];
  savePlan: (
    plan: PlanWindow,
    values: Partial<Pick<PlanWindow, "opensDays" | "closesMinutes" | "repeatsClasses">>,
  ) => void;
  currency: string | null;
  /** What Make-up classes needs besides (stage 182). */
  makeUps: Omit<MakeUpRulesProps, "values" | "save">;
  /** What differs at a location (ADR 2280). */
  at: AtLocations;
}

/** A card of rules: what they are about, then its sentences. */
function Section({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <Card className="gap-1 px-4.5 py-4 shadow-none" role="group" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">
        {label}
      </h2>
      {children}
    </Card>
  );
}

/** "+ Limit how many": what a section holds that few businesses use. Gone when nothing is left. */
function AddRule({
  label,
  rules,
}: {
  label: string;
  rules: { key: string; label: string; onAdd: () => void }[];
}) {
  if (!rules.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="-ml-3 self-start text-primary-ink max-md:h-11">
          <PlusIcon />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {rules.map((rule) => (
          <DropdownMenuItem key={rule.key} className="max-md:min-h-11" onSelect={rule.onAdd}>
            {rule.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** When people on one plan, or paying per class, may book: only what differs from everyone. */
function WindowRow({
  who,
  opensDays,
  closesMinutes,
  onOpens,
  onCloses,
}: {
  who: string;
  opensDays: number | null;
  closesMinutes: number | null;
  onOpens: (value: number | null) => void;
  onCloses: (value: number | null) => void;
}) {
  const none = t("gym.classSettings.asUsual");
  return (
    <SettingLine>
      <span>{t("gym.classSettings.plan.opens", { who })}</span>
      <OpensPick
        label={t("gym.classSettings.plan.opensLabel", { who })}
        most={56}
        rule={{ value: opensDays, none, onPick: onOpens }}
      />
      {beforeWord(opensDays)}
      <span>{t("gym.classSettings.closes")}</span>
      <BeforePick
        label={t("gym.classSettings.plan.closesLabel", { who })}
        title={t("gym.classSettings.closes.title")}
        start={t("gym.classSettings.whenStarts")}
        rule={{ value: closesMinutes, none, onPick: onCloses }}
      />
      {beforeWord(closesMinutes)}
    </SettingLine>
  );
}

const PER_CLASS = "per_class";

function Booking({ values, save, plans, savePlan, at }: SectionProps) {
  // Added on this visit and not changed yet: shown, with nothing of its own to save.
  const [added, setAdded] = useState<readonly string[]>([]);
  const opensDays = numberOf(values.opensDays);
  const opensMinute = numberOf(values.opensMinute);
  const closes = numberOf(values.closesMinutes) ?? 0;
  const perClass = {
    opensDays: numberOf(values.payPerClassOpensDays),
    closesMinutes: numberOf(values.payPerClassClosesMinutes),
  };
  const differs = (row: { opensDays: number | null; closesMinutes: number | null }) =>
    row.opensDays !== null || row.closesMinutes !== null;
  const shown = plans.filter((plan) => differs(plan) || added.includes(plan.id));
  const perClassShown = differs(perClass) || added.includes(PER_CLASS);
  const add = (id: string) => () => setAdded((all) => [...all, id]);
  return (
    <Section label={t("gym.classSettings.section.booking")}>
      <SettingLine>
        <span>{t("gym.classSettings.opens")}</span>
        <OpensPick
          label={t("gym.classSettings.opens.label")}
          most={56}
          rule={{ value: opensDays, onPick: (value) => save({ opensDays: value }) }}
        />
        <span>{t("gym.classSettings.opens.beforeAt")}</span>
        <OpensAtPick
          same={t("gym.classSettings.opens.sameTime")}
          rule={{ value: opensMinute, onPick: (value) => save({ opensMinute: value }) }}
        />
      </SettingLine>
      <RulesAt
        at={at}
        label={t("gym.classSettings.opens.title")}
        usual={{ opensDays, opensMinute }}
      >
        {(rules, label) => (
          <>
            <OpensPick label={label} most={56} rule={rules.opensDays} />
            <span>{t("gym.classSettings.opens.beforeAt")}</span>
            <OpensAtPick
              label={t("gym.classSettings.opens.atPlace", { label })}
              same={t("gym.classSettings.asUsual")}
              rule={rules.opensMinute}
            />
          </>
        )}
      </RulesAt>
      <SettingLine>
        <span>{t("gym.classSettings.closes")}</span>
        <BeforePick
          label={t("gym.classSettings.closes.label")}
          title={t("gym.classSettings.closes.title")}
          start={t("gym.classSettings.whenStarts")}
          rule={{ value: closes, onPick: (value) => save({ closesMinutes: value }) }}
        />
        {beforeWord(closes)}
      </SettingLine>
      <RulesAt
        at={at}
        label={t("gym.classSettings.closes.label")}
        usual={{ closesMinutes: closes }}
      >
        {({ closesMinutes }, label) => (
          <>
            <BeforePick
              label={label}
              title={t("gym.classSettings.closes.title")}
              start={t("gym.classSettings.whenStarts")}
              rule={closesMinutes}
            />
            {beforeWord(closesMinutes.value)}
          </>
        )}
      </RulesAt>
      {shown.map((plan) => (
        <WindowRow
          key={plan.id}
          who={t("gym.classSettings.plan.on", { plan: plan.title })}
          opensDays={plan.opensDays}
          closesMinutes={plan.closesMinutes}
          onOpens={(value) => savePlan(plan, { opensDays: value })}
          onCloses={(value) => savePlan(plan, { closesMinutes: value })}
        />
      ))}
      {perClassShown && (
        <WindowRow
          who={t("gym.classSettings.plan.perClass")}
          opensDays={perClass.opensDays}
          closesMinutes={perClass.closesMinutes}
          onOpens={(value) => save({ payPerClassOpensDays: value })}
          onCloses={(value) => save({ payPerClassClosesMinutes: value })}
        />
      )}
      <Limits values={values} save={save} />
      <Repeats values={values} save={save} plans={plans} savePlan={savePlan} />
      <div className="flex flex-wrap gap-x-5">
        <AddRule
          label={t("gym.classSettings.plan.add")}
          rules={[
            ...plans
              .filter((plan) => !shown.includes(plan))
              .map((plan) => ({ key: plan.id, label: plan.title, onAdd: add(plan.id) })),
            ...(perClassShown
              ? []
              : [
                  {
                    key: PER_CLASS,
                    label: t("gym.classSettings.plan.perClass"),
                    onAdd: add(PER_CLASS),
                  },
                ]),
          ]}
        />
        <AddLimit values={values} save={save} />
      </div>
    </Section>
  );
}

/** Each limit: its setting, what it starts at when it is added, and its name in the "+" list. */
const LIMITS = [
  { name: "mostAtOnce", start: 8, label: "gym.classSettings.limit.atOnce" },
  { name: "mostInDay", start: 2, label: "gym.classSettings.limit.inDay" },
  { name: "overlapAllowed", start: false, label: "gym.classSettings.limit.overlap" },
  { name: "inRowMinutes", start: 15, label: "gym.classSettings.limit.inRow" },
] as const;

const isSet = (values: BookingSettings, name: (typeof LIMITS)[number]["name"]) =>
  name === "overlapAllowed" ? values[name] === false : numberOf(values[name]) !== null;

function AddLimit({ values, save }: Pick<SectionProps, "values" | "save">) {
  return (
    <AddRule
      label={t("gym.classSettings.limit.add")}
      rules={LIMITS.filter((limit) => !isSet(values, limit.name)).map((limit) => ({
        key: limit.name,
        label: t(limit.label),
        onAdd: () => save({ [limit.name]: limit.start }),
      }))}
    />
  );
}

const classes = (n: number) =>
  n === 1 ? t("gym.classSettings.oneClass") : t("gym.classSettings.classes", { count: String(n) });

function Limits({ values, save }: Pick<SectionProps, "values" | "save">) {
  const atOnce = numberOf(values.mostAtOnce);
  const inDay = numberOf(values.mostInDay);
  const inRow = numberOf(values.inRowMinutes);
  const none = t("gym.classSettings.limit.none");
  return (
    <>
      {atOnce !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.limit.atMost")}</span>
          <RulePick
            label={t("gym.classSettings.limit.atOnce")}
            value={atOnce}
            choices={choicesOf([1, 2, 3, 4, 5, 6, 8, 10], atOnce, classes)}
            none={none}
            noneLast
            other={{
              title: t("gym.classSettings.limit.atOnce"),
              unit: "classes",
              min: 1,
              max: 100,
            }}
            onPick={(value) => save({ mostAtOnce: value })}
          />
          <span>{t("gym.classSettings.limit.bookedAtOnce")}</span>
        </SettingLine>
      )}
      {inDay !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.limit.atMost")}</span>
          <RulePick
            label={t("gym.classSettings.limit.inDay")}
            value={inDay}
            choices={choicesOf([1, 2, 3, 4], inDay, classes)}
            none={none}
            noneLast
            other={{ title: t("gym.classSettings.limit.inDay"), unit: "classes", min: 1, max: 20 }}
            onPick={(value) => save({ mostInDay: value })}
          />
          <span>{t("gym.classSettings.limit.aDay")}</span>
        </SettingLine>
      )}
      {values.overlapAllowed === false && (
        <SettingLine>
          <span>{t("gym.classSettings.limit.overlapIs")}</span>
          <RulePick
            label={t("gym.classSettings.limit.overlap")}
            value={0}
            choices={[{ value: "0", label: t("gym.classSettings.limit.notAllowed") }]}
            none={t("gym.classSettings.limit.allowed")}
            noneLast
            onPick={(value) => save({ overlapAllowed: value === null })}
          />
        </SettingLine>
      )}
      {inRow !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.limit.gap")}</span>
          <RulePick
            label={t("gym.classSettings.limit.inRow")}
            value={inRow}
            choices={choicesOf([5, 10, 15, 30, 60], inRow, minutesWords)}
            none={none}
            noneLast
            other={{
              title: t("gym.classSettings.limit.gapTitle"),
              unit: "minutes",
              min: 1,
              max: 720,
            }}
            onPick={(value) => save({ inRowMinutes: value })}
          />
        </SettingLine>
      )}
      {(atOnce !== null || inDay !== null) && (
        <p className="text-[13px] leading-4.5 text-muted-foreground">
          {t("gym.classSettings.limit.waitlists")}
        </p>
      )}
    </>
  );
}

/** Who can have a class every week, in the order the sentence offers them. */
const REPEATS = ["nobody", "plans", "everyone"] as const;

/** The same class every week, and changing to another time (stage 166). */
function Repeats({
  values,
  save,
  plans,
  savePlan,
}: Pick<SectionProps, "values" | "save" | "plans" | "savePlan">) {
  const id = useId();
  const allowed = REPEATS.indexOf(values.repeatAllowed as (typeof REPEATS)[number]);
  const places = numberOf(values.repeatPlaces);
  const all = t("gym.classSettings.repeat.all");
  return (
    <>
      <SettingLine>
        <span>{t("gym.classSettings.repeat.can")}</span>
        <RulePick
          label={t("gym.classSettings.repeat.label")}
          value={allowed < 0 ? 2 : allowed}
          choices={[
            { value: "2", label: t("gym.classSettings.repeat.everyone") },
            { value: "1", label: t("gym.classSettings.repeat.plans") },
            { value: "0", label: t("gym.classSettings.repeat.nobody") },
          ]}
          onPick={(value) => save({ repeatAllowed: REPEATS[value ?? 2] ?? "everyone" })}
        />
      </SettingLine>
      {allowed === 1 &&
        (plans.length ? (
          <fieldset
            aria-label={t("gym.classSettings.repeat.which")}
            className="flex flex-wrap gap-x-5 gap-y-1 pb-1"
          >
            {plans.map((plan) => (
              <Field
                key={plan.id}
                orientation="horizontal"
                className="min-h-9 w-auto max-md:min-h-11"
              >
                <Checkbox
                  id={`${id}-${plan.id}`}
                  checked={plan.repeatsClasses}
                  onCheckedChange={(on) => savePlan(plan, { repeatsClasses: on === true })}
                />
                <FieldLabel htmlFor={`${id}-${plan.id}`} className="font-normal">
                  {plan.title}
                </FieldLabel>
              </Field>
            ))}
          </fieldset>
        ) : (
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            {t("gym.classSettings.repeat.noPlans")}
          </p>
        ))}
      {allowed !== 0 && (
        <SettingLine>
          <span>{t("gym.classSettings.repeat.take")}</span>
          <RulePick
            label={t("gym.classSettings.repeat.places")}
            value={places}
            choices={choicesOf([5, 10, 15, 20], places, (n) =>
              t("gym.classSettings.repeat.count", { count: n }),
            )}
            none={all}
            other={{
              title: t("gym.classSettings.repeat.places"),
              unit: "places",
              min: 1,
              max: 1000,
            }}
            onPick={(value) => save({ repeatPlaces: value })}
          />
          <span>{t("gym.classSettings.repeat.before")}</span>
        </SettingLine>
      )}
      <SettingLine>
        <span>{t("gym.classSettings.change.can")}</span>
        <RulePick
          label={t("gym.classSettings.change.label")}
          value={values.changeAllowed === false ? 0 : 1}
          choices={[
            { value: "1", label: t("gym.classSettings.change.on") },
            { value: "0", label: t("gym.classSettings.change.off") },
          ]}
          onPick={(value) => save({ changeAllowed: value !== 0 })}
        />
      </SettingLine>
    </>
  );
}

function Cancelling({ values, save, at, currency }: SectionProps) {
  const early = numberOf(values.nightBeforeMinute);
  const fees = numberOf(values.lateFee) !== null || numberOf(values.noShowFee) !== null;
  const free = numberOf(values.freeMisses) !== null || fees;
  const tooMany = numberOf(values.missedMost) !== null;
  // Opened on this visit and holding nothing of its own yet.
  const [opened, setOpened] = useState<readonly string[]>([]);
  const open = (key: string) => () => setOpened((all) => [...all, key]);
  const perClass =
    opened.includes("perClass") ||
    Boolean(values.payPerClassAfterFree) ||
    numberOf(values.payPerClassCredit) !== null;
  const notTheirs = opened.includes("notTheirs") || values.exemptGivesBack === false;
  return (
    <Section label={t("gym.classSettings.section.cancelling")}>
      <CancelLine
        at={at}
        rule={{
          value: numberOf(values.lateMinutes) ?? 0,
          onPick: (value) => save({ lateMinutes: value }),
        }}
      />
      {early !== null && (
        <NightLine
          before={{
            value: early,
            // Both or neither: one without the other is no rule at all.
            onPick: (value) =>
              save({
                nightBeforeMinute: value,
                ...(value === null ? { nightCutoffMinute: null } : {}),
              }),
          }}
          at={{
            value: numberOf(values.nightCutoffMinute),
            onPick: (value) => save({ nightCutoffMinute: value }),
          }}
        />
      )}
      <AfterLine
        value={values.afterFree === "no" ? "no" : "uses"}
        onPick={(value) => save({ afterFree: value })}
      />
      {perClass && <PerClassLine values={values} save={save} />}
      {fees && <FeeLines values={values} save={save} currency={currency} />}
      {free && <FreeOnesLine values={values} save={save} />}
      {notTheirs && <NotTheirsLine values={values} save={save} />}
      {tooMany && <TooManyLines values={values} save={save} />}
      <div>
        <AddRule
          label={t("gym.classSettings.cancel.add")}
          rules={[
            {
              key: "night",
              here: early !== null,
              label: t("gym.classSettings.night.add"),
              onAdd: () => save({ nightBeforeMinute: 600, nightCutoffMinute: 1260 }),
            },
            {
              key: "fees",
              here: fees,
              label: t("gym.classSettings.fee.add"),
              onAdd: () => save({ lateFee: 10, noShowFee: 20 }),
            },
            {
              key: "free",
              here: free,
              label: t("gym.classSettings.free.label"),
              onAdd: () => save({ freeMisses: 1 }),
            },
            {
              key: "tooMany",
              here: tooMany,
              label: t("gym.classSettings.tooMany.add"),
              onAdd: () => save({ missedMost: 3 }),
            },
            {
              key: "perClass",
              here: perClass,
              label: t("gym.classSettings.plan.perClass"),
              onAdd: open("perClass"),
            },
            {
              key: "notTheirs",
              here: notTheirs,
              label: t("gym.classSettings.notTheirs.add"),
              onAdd: open("notTheirs"),
            },
          ].filter((rule) => !rule.here)}
        />
      </div>
    </Section>
  );
}

function FreeClass({ values, save, makeUps }: SectionProps) {
  return (
    <Section label={t("gym.classSettings.section.freeClass")}>
      <FreeClassRules
        values={values}
        save={save}
        classTypes={makeUps.classTypes}
        saveClassType={makeUps.saveClassType}
      />
    </Section>
  );
}

function MakeUps({ values, save, makeUps }: SectionProps) {
  return (
    <Section label={t("gym.classSettings.section.makeUps")}>
      <MakeUpRules values={values} save={save} {...makeUps} />
    </Section>
  );
}

/** The waitlist's rules that few businesses use, each with what it starts at when it is added. */
const WAITLIST_EXTRAS = [
  { name: "waitlistMost", label: "gym.classSettings.waitlist.mostLabel", start: 10 },
  { name: "dropFreeMinutes", label: "gym.classSettings.waitlist.dropLabel", start: 30 },
] as const;

function Waitlist({ values, save, at }: SectionProps) {
  const way = wayOf(values.waitlistWay) ?? "next";
  const quiet = {
    from: numberOf(values.askQuietFrom) ?? 0,
    until: numberOf(values.askQuietUntil) ?? 0,
  };
  const hasQuiet = quiet.from !== quiet.until;
  const dropFree = numberOf(values.dropFreeMinutes);
  const most = numberOf(values.waitlistMost);
  return (
    <Section label={t("gym.classSettings.section.waitlist")}>
      <SettingLine says={t("gym.classSettings.waitlist.after")}>
        <span>{t("gym.classSettings.waitlist.place")}</span>
        <WayPick rule={{ value: way, onPick: (value) => save({ waitlistWay: value }) }} />
        <span>{t("gym.classSettings.waitlist.until")}</span>
        <StopsPick
          rule={{
            value: numberOf(values.promotionMinutes) ?? 0,
            onPick: (value) => save({ promotionMinutes: value }),
          }}
        />
      </SettingLine>
      <StopsAt rule={{ value: numberOf(values.promotionMinutes) ?? 0, onPick: () => {} }} at={at} />
      {way === "ask" && (
        <AnswerLine
          before={t("gym.classSettings.waitlist.answer")}
          rule={{
            value: numberOf(values.answerMinutes) ?? 60,
            onPick: (value) => save({ answerMinutes: value }),
          }}
        />
      )}
      {way !== "next" && hasQuiet && (
        <SettingLine says={t("gym.classSettings.waitlist.quietSays")}>
          <span>
            {t(
              way === "ask"
                ? "gym.classSettings.waitlist.quietAsk"
                : "gym.classSettings.waitlist.quietTell",
            )}
          </span>
          <RulePick
            label={t("gym.classSettings.waitlist.quietFrom")}
            value={quiet.from}
            choices={choicesOf(OPENS_AT, quiet.from, minuteWords)}
            none={t("gym.classSettings.waitlist.quietNone")}
            noneLast
            onPick={(value) =>
              save(value === null ? { askQuietFrom: 0, askQuietUntil: 0 } : { askQuietFrom: value })
            }
          />
          <span>{t("gym.classSettings.waitlist.quietAnd")}</span>
          <RulePick
            label={t("gym.classSettings.waitlist.quietUntil")}
            value={quiet.until}
            choices={choicesOf(OPENS_AT, quiet.until, minuteWords)}
            onPick={(value) => save({ askQuietUntil: value })}
          />
        </SettingLine>
      )}
      {most !== null && (
        <MostWaitingLine
          rule={{
            value: most,
            none: t("gym.classSettings.waitlist.mostNone"),
            onPick: (value) => save({ waitlistMost: value }),
          }}
        />
      )}
      {dropFree !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.waitlist.drop")}</span>
          <RulePick
            label={t("gym.classSettings.waitlist.dropLabel")}
            value={dropFree}
            choices={choicesOf(DROP_FREE_MINUTES, dropFree, minutesWords)}
            none={t("gym.classSettings.waitlist.dropNone")}
            noneLast
            other={{
              title: t("gym.classSettings.waitlist.dropLabel"),
              unit: "minutes",
              min: 1,
              max: 1440,
            }}
            onPick={(value) => save({ dropFreeMinutes: value })}
          />
        </SettingLine>
      )}
      <AddRule
        label={t("gym.classSettings.waitlist.add")}
        rules={[
          ...WAITLIST_EXTRAS.filter(({ name }) => numberOf(values[name]) === null).map(
            ({ name, label, start }) => ({
              key: name,
              label: t(label),
              onAdd: () => save({ [name]: start }),
            }),
          ),
          ...(way !== "next" && !hasQuiet
            ? [
                {
                  key: "quiet",
                  label: t("gym.classSettings.waitlist.quietAdd"),
                  onAdd: () => save({ askQuietFrom: 21 * 60, askQuietUntil: 7 * 60 }),
                },
              ]
            : []),
        ]}
      />
    </Section>
  );
}

/** What the day's own rules start at when one is added; each is off until then. */
const DAY_EXTRAS = [
  { name: "giveAwayMinutes", label: "gym.classSettings.day.giveAway", start: 5 },
  { name: "smallClassFewer", label: "gym.classSettings.day.small", start: 3 },
  { name: "coachPlaces", label: "gym.classSettings.day.coach", start: 10 },
  { name: "staffPlaces", label: "gym.classSettings.day.staff", start: 2 },
  { name: "stoppedDays", label: "gym.classSettings.day.stopped", start: 10 },
] as const;

function OnTheDay({ values, save, at }: SectionProps) {
  const rule = (name: string) => ({
    value: numberOf(values[name]),
    onPick: (value: number | null) => save({ [name]: value }),
  });
  const has = (name: string) => (numberOf(values[name]) ?? 0) > 0 || hasAt(at, name);
  const stopped = numberOf(values.stoppedDays);
  return (
    <Section label={t("gym.classSettings.section.onTheDay")}>
      <CheckInLine
        at={at}
        rules={{
          checkInOpensMinutes: rule("checkInOpensMinutes"),
          checkInClosesMinutes: rule("checkInClosesMinutes"),
        }}
      />
      {has("giveAwayMinutes") && (
        <>
          <GiveAwayLine at={at} rules={{ giveAwayMinutes: rule("giveAwayMinutes") }} />
          <SettingLine>
            <span>{t("gym.classSettings.day.theirClass")}</span>
            <WordPick
              label={t("gym.classSettings.day.countsLabel")}
              value={values.giveAwayCounts === true ? "yes" : "no"}
              choices={[
                { value: "no", label: t("gym.classSettings.day.goesBack") },
                { value: "yes", label: t("gym.classSettings.day.noShow") },
              ]}
              onPick={(value) => save({ giveAwayCounts: value === "yes" })}
            />
          </SettingLine>
        </>
      )}
      {has("smallClassFewer") && (
        <SmallClassLine
          at={at}
          rules={{
            smallClassFewer: rule("smallClassFewer"),
            smallClassMinutes: rule("smallClassMinutes"),
          }}
          then={{
            value: textOf(values.smallClassThen) || "ask",
            onPick: (value) => save({ smallClassThen: value }),
          }}
        />
      )}
      {has("coachPlaces") && <PerCoachLine at={at} rules={{ coachPlaces: rule("coachPlaces") }} />}
      {has("staffPlaces") && (
        <StaffPlacesLine
          at={at}
          rules={{
            staffPlaces: rule("staffPlaces"),
            staffPlacesMinutes: rule("staffPlacesMinutes"),
          }}
        />
      )}
      {stopped !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.day.tellStaff")}</span>
          <RulePick
            label={t("gym.classSettings.day.stopped")}
            value={stopped}
            choices={choicesOf([7, 10, 14, 21, 30], stopped, daysWords)}
            none={t("gym.classSettings.day.stoppedNever")}
            noneLast
            other={{
              title: t("gym.classSettings.day.stopped"),
              unit: "days",
              min: 1,
              max: 365,
            }}
            onPick={(value) => save({ stoppedDays: value })}
          />
        </SettingLine>
      )}
      <SettingSentence
        control="switch"
        before={t("gym.classSettings.day.walkIns")}
        hasAfter={false}
        hasSays
        says={t("gym.classSettings.day.walkInsSays")}
        switchProps={{
          checked: values.walkIns !== false,
          onCheckedChange: (on: boolean) => save({ walkIns: on }),
        }}
      />
      <ReminderLine
        at={at}
        rule={{
          value: numberOf(values.reminderMinutes) ?? 0,
          onPick: (value) => save({ reminderMinutes: value }),
        }}
      />
      <SettingSentence
        control="switch"
        before={t("gym.bring.remind")}
        hasAfter={false}
        hasSays
        says={t("gym.bring.remindSays")}
        switchProps={{
          checked: values.remindWhatToBring !== false,
          onCheckedChange: (on: boolean) => save({ remindWhatToBring: on }),
        }}
      />
      <AddRule
        label={t("gym.classSettings.day.add")}
        rules={DAY_EXTRAS.filter(({ name }) => !has(name)).map(({ name, label, start }) => ({
          key: name,
          label: t(label),
          onAdd: () => save({ [name]: start }),
        }))}
      />
    </Section>
  );
}

/** What the timetable shows, and to whom (stage 154). */
function TimetableShows({ values, save }: SectionProps) {
  const opens = numberOf(values.onlineOpensMinutes) ?? 0;
  return (
    <Section label={t("gym.classSettings.section.timetable")}>
      <SettingLine>
        <span>{t("gym.classSettings.timetable.for")}</span>
        <WordPick
          label={t("gym.classSettings.timetable.for")}
          value={textOf(values.timetableFor) || "everyone"}
          choices={[
            { value: "everyone", label: t("gym.classSettings.timetable.everyone") },
            { value: "members", label: t("gym.classSettings.timetable.members") },
          ]}
          onPick={(value) => save({ timetableFor: value })}
        />
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.timetable.places")}</span>
        <WordPick
          label={t("gym.classSettings.timetable.places")}
          value={textOf(values.placesLeft) || "exact"}
          choices={[
            { value: "exact", label: t("gym.classSettings.timetable.always") },
            { value: "low", label: t("gym.classSettings.timetable.nearlyFull") },
            { value: "availability", label: t("gym.classSettings.timetable.never") },
          ]}
          onPick={(value) => save({ placesLeft: value })}
        />
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.timetable.going")}</span>
        <WordPick
          label={t("gym.classSettings.timetable.going")}
          value={values.whosGoing === false ? "no" : "yes"}
          choices={[
            { value: "yes", label: t("gym.classSettings.timetable.goingYes") },
            { value: "no", label: t("gym.classSettings.timetable.goingNo") },
          ]}
          onPick={(value) => save({ whosGoing: value === "yes" })}
        />
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.timetable.link")}</span>
        <BeforePick
          label={t("gym.classSettings.timetable.link")}
          title={t("gym.classSettings.timetable.linkTitle")}
          start={t("gym.classSettings.whenStarts")}
          usual={[5, 10, 15, 30, 60]}
          most={1440}
          rule={{ value: opens, onPick: (value) => save({ onlineOpensMinutes: value }) }}
        />
        {beforeWord(opens)}
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.timetable.standIn")}</span>
        <WordPick
          label={t("gym.classSettings.timetable.standIn")}
          value={values.tellCoachChange === true ? "yes" : "no"}
          choices={[
            { value: "yes", label: t("gym.classSettings.timetable.told") },
            { value: "no", label: t("gym.classSettings.timetable.notTold") },
          ]}
          onPick={(value) => save({ tellCoachChange: value === "yes" })}
        />
      </SettingLine>
    </Section>
  );
}

/** A page about each coach: whether there is one, and who says yes to their words (stage 186). */
function CoachPages({ values, save }: SectionProps) {
  const pages = textOf(values.coachPages) || "on";
  return (
    <Section label={t("gym.classSettings.section.coaches")}>
      <SettingLine>
        <span>{t("gym.classSettings.coaches.pages")}</span>
        <WordPick
          label={t("gym.classSettings.coaches.pages")}
          value={pages}
          choices={[
            { value: "on", label: t("gym.classSettings.coaches.on") },
            { value: "off", label: t("gym.classSettings.coaches.off") },
          ]}
          onPick={(value) => save({ coachPages: value })}
        />
      </SettingLine>
      {pages === "on" && (
        <SettingLine>
          <span>{t("gym.classSettings.coaches.words")}</span>
          <WordPick
            label={t("gym.classSettings.coaches.words")}
            value={textOf(values.coachWords) || "straight"}
            choices={[
              { value: "straight", label: t("gym.classSettings.coaches.straight") },
              { value: "checked", label: t("gym.classSettings.coaches.checked") },
            ]}
            onPick={(value) => save({ coachWords: value })}
          />
        </SettingLine>
      )}
    </Section>
  );
}

function OneClass({ values, save, currency, at }: SectionProps) {
  const held = numberOf(values.dropInHoldPercent) ?? 0;
  const kept = numberOf(values.payHoldMinutes) ?? 10;
  return (
    <Section label={t("gym.classSettings.section.oneClass")}>
      <PriceLine
        at={at}
        currency={currency}
        rule={{
          value: numberOf(values.dropInPrice),
          onPick: (value) => save({ dropInPrice: value }),
        }}
      />
      {numberOf(values.dropInPrice) !== null && (
        <SettingLine>
          <span>{t("gym.classSettings.held.upTo")}</span>
          <RulePick
            label={t("gym.classSettings.held.label")}
            value={held}
            choices={choicesOf([25, 50, 75, 100], held, (n) => `${n}%`)}
            other={{ title: t("gym.classSettings.held.label"), unit: "percent", min: 0, max: 100 }}
            onPick={(value) => save({ dropInHoldPercent: value })}
          />
          <span>{t("gym.classSettings.held.after")}</span>
        </SettingLine>
      )}
      <SettingLine says={t("gym.classSettings.kept.says")}>
        <span>{t("gym.classSettings.kept.before")}</span>
        <RulePick
          label={t("gym.classSettings.kept.label")}
          value={kept}
          choices={choicesOf([5, 10, 15, 20, 30], kept, minutesWords)}
          other={{ title: t("gym.classSettings.kept.label"), unit: "minutes", min: 5, max: 60 }}
          onPick={(value) => save({ payHoldMinutes: value })}
        />
        <span>{t("gym.classSettings.kept.after")}</span>
      </SettingLine>
    </Section>
  );
}

function OneToOnes({ values, save, at }: SectionProps) {
  const opens = numberOf(values.appointmentOpensDays);
  const closes = numberOf(values.appointmentClosesMinutes) ?? 0;
  const late = numberOf(values.appointmentLateMinutes) ?? 0;
  return (
    <Section label={t("gym.classSettings.section.oneToOnes")}>
      <SettingLine>
        <span>{t("gym.classSettings.opens")}</span>
        <OpensPick
          label={t("gym.classSettings.oneToOnes.opens")}
          most={365}
          rule={{
            value: opens,
            onPick: (value) => save({ appointmentOpensDays: value }),
          }}
        />
        <span>{t("gym.classSettings.before")}</span>
        <span>{t("gym.classSettings.closes")}</span>
        <BeforePick
          label={t("gym.classSettings.oneToOnes.closes")}
          title={t("gym.classSettings.closes.title")}
          start={t("gym.classSettings.whenItStarts")}
          rule={{ value: closes, onPick: (value) => save({ appointmentClosesMinutes: value }) }}
        />
        {beforeWord(closes)}
      </SettingLine>
      <RulesAt
        at={at}
        label={t("gym.classSettings.oneToOnes.opens")}
        usual={{ appointmentOpensDays: opens, appointmentClosesMinutes: closes }}
      >
        {({ appointmentOpensDays, appointmentClosesMinutes }, label) => (
          <>
            <OpensPick label={label} most={365} rule={appointmentOpensDays} />
            <span>{t("gym.classSettings.before")}</span>
            <span>{t("gym.classSettings.closes")}</span>
            <BeforePick
              label={t("gym.classSettings.closes.atPlace", { label })}
              title={t("gym.classSettings.closes.title")}
              start={t("gym.classSettings.whenItStarts")}
              rule={appointmentClosesMinutes}
            />
            {beforeWord(appointmentClosesMinutes.value)}
          </>
        )}
      </RulesAt>
      <SettingLine says={t("gym.classSettings.oneToOnes.lateSays")}>
        <span>{t("gym.classSettings.cancel.free")}</span>
        <BeforePick
          label={t("gym.classSettings.oneToOnes.late")}
          title={t("gym.classSettings.cancel.title")}
          start={t("gym.classSettings.itStarts")}
          rule={{ value: late, onPick: (value) => save({ appointmentLateMinutes: value }) }}
        />
        {beforeWord(late)}
      </SettingLine>
      <RulesAt
        at={at}
        label={t("gym.classSettings.oneToOnes.late")}
        usual={{ appointmentLateMinutes: late }}
      >
        {({ appointmentLateMinutes }, label) => (
          <>
            <BeforePick
              label={label}
              title={t("gym.classSettings.cancel.title")}
              start={t("gym.classSettings.itStarts")}
              rule={appointmentLateMinutes}
            />
            {beforeWord(appointmentLateMinutes.value)}
          </>
        )}
      </RulesAt>
      <ReminderLine
        at={at}
        setting="appointmentReminderMinutes"
        label={t("gym.classSettings.oneToOnes.reminder")}
        title={t("gym.classSettings.oneToOnes.reminderTitle")}
        rule={{
          value: numberOf(values.appointmentReminderMinutes) ?? 0,
          onPick: (value) => save({ appointmentReminderMinutes: value }),
        }}
      />
    </Section>
  );
}

/** A setting typed as words, saved with its button. */
function TypedSetting({
  label,
  says,
  value,
  onSave,
}: {
  label: string;
  says: string;
  value: string;
  onSave: (value: string | null) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text.trim() || null);
      }}
    >
      <Field need="optional" className="py-1.5">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <div className="flex gap-2">
          <Input
            id={id}
            className="max-md:h-11"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {text.trim() !== value && (
            <Button type="submit" variant="outline" className="max-md:h-11">
              {t("gym.classSettings.save")}
            </Button>
          )}
        </div>
        <FieldDescription>{says}</FieldDescription>
      </Field>
    </Form>
  );
}

/** Whether any location has a rule of its own that is on. */
const hasAt = (at: AtLocations, name: string) => Object.values(at.own(name)).some((n) => n > 0);

const textOf = (value: unknown) => (typeof value === "string" ? value : "");

function Emails({ values, save }: SectionProps) {
  const asked = numberOf(values.feedbackMinutes) ?? 0;
  return (
    <Section label={t("gym.classSettings.section.emails")}>
      <TypedSetting
        key={`link:${textOf(values.bookingsUrl)}`}
        label={t("gym.classSettings.emails.link")}
        says={t("gym.classSettings.emails.linkSays")}
        value={textOf(values.bookingsUrl)}
        onSave={(value) => save({ bookingsUrl: value })}
      />
      <TypedSetting
        key={`form:${textOf(values.feedbackForm)}`}
        label={t("gym.classSettings.emails.form")}
        says={t("gym.classSettings.emails.formSays")}
        value={textOf(values.feedbackForm)}
        onSave={(value) => save({ feedbackForm: value })}
      />
      {textOf(values.feedbackForm) && (
        <SettingLine>
          <span>{t("gym.classSettings.emails.ask")}</span>
          <RulePick
            label={t("gym.classSettings.emails.askLabel")}
            value={asked}
            choices={choicesOf([0, 60, 180, 1440], asked, (n) =>
              n === 0 ? t("gym.classSettings.emails.atOnce") : minutesWords(n),
            )}
            other={{
              title: t("gym.classSettings.emails.askLabel"),
              unit: "minutes",
              min: 0,
              max: 2880,
            }}
            onPick={(value) => save({ feedbackMinutes: value })}
          />
          <span>
            {asked === 0
              ? t("gym.classSettings.emails.whenTicked")
              : t("gym.classSettings.emails.afterTicked")}
          </span>
        </SettingLine>
      )}
    </Section>
  );
}

/** The page's sections, in the order things happen; every setting of Bookings is in one. */
export const SECTIONS: readonly { key: string; Section: ComponentType<SectionProps> }[] = [
  { key: "booking", Section: Booking },
  { key: "freeClass", Section: FreeClass },
  { key: "cancelling", Section: Cancelling },
  { key: "makeUps", Section: MakeUps },
  { key: "waitlist", Section: Waitlist },
  { key: "onTheDay", Section: OnTheDay },
  { key: "timetable", Section: TimetableShows },
  { key: "coaches", Section: CoachPages },
  { key: "oneClass", Section: OneClass },
  { key: "oneToOnes", Section: OneToOnes },
  { key: "emails", Section: Emails },
];

function PreviewLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-t py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

/** What a member with a plan reads before a late cancel, on their first one of the year. */
function lateSays(values: BookingSettings, currency: string | null): string {
  if (values.afterFree === "no") return t("gym.classSettings.preview.late.no");
  const fee = numberOf(values.lateFee) ?? 0;
  const next = fee > 0 ? { fee: formatMajor(fee, currency) } : null;
  if (freeOnesOf(values) > 0) {
    return next
      ? t("gym.classSettings.preview.late.freeFee", next)
      : t("gym.classSettings.preview.late.free");
  }
  return next ? t("gym.classSettings.preview.late.fee", next) : t("gym.classSettings.preview.late");
}

/** What a member sees of a class with the rules as they are, on their phone. */
function Preview({
  values,
  title,
  currency,
}: {
  values: BookingSettings;
  title: string;
  currency: string | null;
}) {
  const seen = previewOf(values, todayIn(viewerTimeZone()));
  const atOnce = numberOf(values.mostAtOnce);
  const inDay = numberOf(values.mostInDay);
  const makeUps = values.makeUps === "all" || values.makeUps === "chosen";
  const late = lateSays(values, currency);
  return (
    <aside
      aria-label={t("gym.classSettings.preview")}
      className="dark w-full shrink-0 lg:max-w-80 rounded-[1.625rem] border bg-background px-4 py-4.5 text-foreground"
    >
      <p className="mb-3 text-[13px] text-muted-foreground">{t("gym.classSettings.preview")}</p>
      <p className="text-xl font-bold">{title}</p>
      <p className="mb-3 text-sm text-muted-foreground">{seen.when}</p>
      <p className="mb-3 rounded-lg bg-muted px-3 py-2.5 text-sm font-medium">
        {t("gym.classSettings.preview.opens", { when: seen.opens })}
      </p>
      <dl>
        <PreviewLine
          label={t("gym.classSettings.preview.closes")}
          value={seen.closes ?? t("gym.classSettings.preview.whenStarts")}
        />
        <PreviewLine label={t("gym.classSettings.preview.cancel")} value={seen.cancel} />
        {makeUps && (
          <PreviewLine
            label={t("gym.classSettings.preview.makeUp")}
            value={t("gym.classSettings.preview.makeUpBefore", {
              time: minutesWords(numberOf(values.makeUpMinutes) ?? 0),
            })}
          />
        )}
        <PreviewLine
          label={t("gym.classSettings.preview.full")}
          value={t(`gym.classSettings.preview.full.${wayOf(values.waitlistWay) ?? "next"}`)}
        />
        {atOnce !== null && (
          <PreviewLine label={t("gym.classSettings.preview.atOnce")} value={classes(atOnce)} />
        )}
        {inDay !== null && (
          <PreviewLine label={t("gym.classSettings.preview.inDay")} value={classes(inDay)} />
        )}
      </dl>
      <p className="mt-2 rounded-lg bg-muted px-3 py-2.5 text-sm">{late}</p>
    </aside>
  );
}

/** Whose values differ: the pack's own settings. */
const OWNER = { extension: "bookings" };

export function ClassSettings({ bookings, links }: { bookings: Hooks; links?: ScreenLinks }) {
  const settings = bookings.useSettings();
  const save = bookings.useSaveSettings();
  // Without Memberships there are no plans to differ: the reads are refused, and none are offered.
  const plans = bookings.usePlans();
  const passes = bookings.usePassTypes();
  const savePlan = bookings.useSaveRecord();
  const type = bookings.useFirstClassType();
  const currency = bookings.useCurrency();
  const classTypes = bookings.useClassTypes();
  const terms = bookings.useTerms(todayIn(viewerTimeZone()));
  const at = useAtLocations(bookings, OWNER);
  // What was picked here and not read again yet: the page never shows the old number after a pick.
  const [picked, setPicked] = useState<Record<string, Record<string, unknown>>>({});
  if (settings.isPending) return <PageSkeleton shape="form" className="max-w-172" />;
  const current = save.data ?? settings.data?.items.find((item) => item.extension === "bookings");
  if (!current) return <FieldError>{t("gym.classSettings.notRead")}</FieldError>;
  const windows = [
    ...planWindows("memberships.plan", plans.data?.items ?? []),
    ...planWindows("memberships.passtype", passes.data?.items ?? []),
  ].map((plan): PlanWindow => ({ ...plan, ...picked[plan.id] }));
  const types = makeUpClassTypes(classTypes.data?.items ?? []).map(
    (one): MakeUpClassType => ({ ...one, ...picked[one.id] }),
  );
  const change = async (object: string, id: string, values: Record<string, unknown>) => {
    try {
      await savePlan.mutateAsync({ object, id, values });
      setPicked((all) => ({ ...all, [id]: { ...all[id], ...values } }));
    } catch {
      // Said above the rules (`savePlan.error`); the sentence keeps what is saved.
    }
  };
  const failed = save.error ?? savePlan.error ?? at.error;
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="grid w-full max-w-172 gap-3">
        {failed ? <FieldError>{t("gym.classSettings.notSaved")}</FieldError> : null}
        {SECTIONS.map(({ key, Section: Rules }) => (
          <Rules
            key={key}
            values={current.values}
            save={(values) => save.mutate({ extension: "bookings", values })}
            plans={windows}
            savePlan={(plan, values) => void change(plan.object, plan.id, values)}
            currency={currency.data?.baseCurrency ?? null}
            makeUps={{
              classTypes: types,
              saveClassType: (one, values) => void change("bookings.classtype", one.id, values),
              terms: (terms.data?.items ?? []).map((term) => textOf(term.values.name)),
              ...(links ? { links } : {}),
            }}
            at={at}
          />
        ))}
      </div>
      <Preview
        values={current.values}
        currency={currency.data?.baseCurrency ?? null}
        title={textOf(type.data?.items[0]?.values.name) || t("gym.classSettings.preview.className")}
      />
    </div>
  );
}
