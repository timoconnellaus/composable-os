// The plan editor (stage 151): a plan's name, what it includes and its prices, with what members
// see beside it, live. Each price is one line; what a gym rarely sets sits behind a "+" link until
// it is opened or holds something. It holds what is typed (the pack's plan-form.ts), and saves it
// with `x.memberships.savePlan`; what may be sold, and what a member is charged, is the host's.
//
// Joining fees (stage 160), cancelling (stage 161), ages (stage 144), who can have it (stage 170) and
// what somebody needs first (stage 157) have a section here, and pausing (stage 162).
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "New plan".
import { formatDay, todayIn } from "@composable-os/client";
import {
  blankPlan,
  formOf,
  hidesPrices,
  inputOf,
  type MembershipsHooks,
  moveChoices,
  newPrice,
  PLAN_CHOICE_NAME,
  type PlanChoiceOf,
  type PlanForm,
  type PlanProblems,
  problemsOf,
  type ShowAs,
  type StaffPlan,
  withAges,
  withoutPrice,
  withPrice,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { type ReactNode, useId, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";
import {
  PageBack,
  PageBackMark,
  PageHeader,
  pageWidthClass,
} from "../ui-page-layout/page-layout.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { cn } from "../ui-utils/utils.ts";
import { WhoPick } from "../ui-who-pick/who-pick.tsx";
import { Cancelling } from "./cancelling.tsx";
import { JoiningFees } from "./joining-fees.tsx";
import { Pausing } from "./pausing.tsx";
import { PlanPreview } from "./plan-preview.tsx";
import { PriceRow, type WhoChoices } from "./price-row.tsx";
import { AddLink, Chips, type Choice, Sentence } from "./sentence.tsx";

type Hooks = Pick<
  MembershipsHooks,
  "useSavePlan" | "usePlanChoices" | "useProofKinds" | "useNeedsChoices"
>;

/** A part of the plan, with a line over it. Its heading is left out for the "+" links. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      {title ? <h2 className="text-base font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

const WEEKDAYS: Choice[] = [
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
  "Sundays",
].map((label, at) => ({ value: String(at + 1), label }));
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const DATES: Choice[] = Array.from({ length: 28 }, (_, at) => ({
  value: String(at + 1),
  label: ordinal(at + 1),
}));
const TRIALS = [7, 14, 21, 30];
const UNLIMITED = "unlimited";
const ANY_AGE = "any";
const AS_SETTINGS = "settings";
const PICK = "pick";
/** The ages a gym usually sets, and the one held. */
const agesUpTo = (unit: PlanForm["agesIn"], held: string): string[] => {
  const usual = Array.from(
    { length: unit === "months" ? 36 : 21 },
    (_, at) => at + (unit === "months" ? 0 : 1),
  );
  const all = new Set([...usual, ...(unit === "months" ? [] : [50, 55, 60, 65, 70])]);
  if (held) all.add(Number(held));
  return [...all].sort((a, b) => a - b).map(String);
};

const usesChoices = (form: PlanForm): Choice[] => {
  const usual = [
    ...[1, 2, 3, 4, 5].map((n) => [n, "week"] as const),
    ...[4, 8, 12].map((n) => [n, "month"] as const),
  ];
  const held = [Number(form.uses), form.per] as const;
  const all =
    form.uses && !usual.some(([n, per]) => n === held[0] && per === held[1])
      ? [...usual, held]
      : usual;
  return [
    { value: UNLIMITED, label: t("gym.memberships.plans.unlimitedClasses") },
    ...all.map(([n, per]) => ({
      value: `${n}:${per}`,
      label: t(`gym.memberships.plans.per${per === "week" ? "Week" : "Month"}N`, { count: n }),
    })),
  ];
};

/** Where a plan or a pass works, for a business with more than one location (ADR 2281). */
export function WorksAt({
  locations,
  value,
  problem,
  onChange,
}: {
  locations: readonly { id: string; name: string }[];
  value: Pick<PlanForm, "worksAt" | "locations">;
  problem?: string | undefined;
  onChange: (change: Partial<Pick<PlanForm, "worksAt" | "locations">>) => void;
}) {
  if (locations.length < 2) return null;
  return (
    <>
      <Sentence
        before={t("gym.memberships.plans.worksAt")}
        choices={[
          { value: "every", label: t("gym.memberships.plans.worksAtEvery") },
          { value: "home", label: t("gym.memberships.plans.worksAtHome") },
          { value: "chosen", label: t("gym.memberships.plans.worksAtChosen") },
        ]}
        value={value.worksAt}
        onPick={(worksAt) => onChange({ worksAt: worksAt as PlanForm["worksAt"] })}
      />
      {value.worksAt === "chosen" ? (
        <Chips
          label={t("gym.memberships.plans.locations")}
          choices={locations.map((l) => ({ value: l.id, label: l.name }))}
          value={value.locations}
          onChange={(chosen) => onChange({ locations: chosen })}
        />
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </>
  );
}

/** Names of an object's records, to choose from. */
export function useChoices(memberships: Pick<Hooks, "usePlanChoices">, of: PlanChoiceOf): Choice[] {
  const { data } = memberships.usePlanChoices(of);
  return (data?.items ?? []).map((r) => ({
    value: r.id,
    label: String(r.values[PLAN_CHOICE_NAME[of]] ?? ""),
  }));
}

/** What happens on the birthday that makes someone too old for the plan (ADR 2233). */
function TooOldChoice({
  form,
  plans,
  currency,
  problem,
  onChange,
}: {
  form: PlanForm;
  plans: readonly StaffPlan[];
  currency: string | null;
  problem: string | undefined;
  onChange: (change: Partial<PlanForm>) => void;
}) {
  const moves = moveChoices(form, plans, currency);
  const held = moves.find(
    (m) => m.planId === form.tooOldPlan && (!form.tooOldPrice || m.priceId === form.tooOldPrice),
  );
  return (
    <>
      <Sentence
        before={t("gym.memberships.plans.tooOldBefore")}
        choices={[
          { value: AS_SETTINGS, label: t("gym.memberships.plans.tooOldSettings") },
          { value: "ask", label: t("gym.memberships.plans.tooOldAsk") },
          { value: "end", label: t("gym.memberships.plans.tooOldEnd") },
          ...(moves.length || form.tooOld === "move"
            ? [{ value: "move", label: t("gym.memberships.plans.tooOldMove") }]
            : []),
        ]}
        value={form.tooOld ?? AS_SETTINGS}
        onPick={(value) => {
          const first = moves.length === 1 ? moves[0] : undefined;
          onChange({
            tooOld: value === AS_SETTINGS ? null : (value as NonNullable<PlanForm["tooOld"]>),
            ...(value === "move" && !form.tooOldPlan && first
              ? { tooOldPlan: first.planId, tooOldPrice: first.priceId }
              : {}),
          });
        }}
      />
      {form.tooOld === "move" ? (
        <Sentence
          before={t("gym.memberships.plans.tooOldTo")}
          choices={[
            ...(held ? [] : [{ value: PICK, label: t("gym.memberships.plans.tooOldPick") }]),
            ...moves.map((m) => ({ value: m.priceId, label: m.label })),
          ]}
          value={held?.priceId ?? PICK}
          onPick={(value) => {
            const picked = moves.find((m) => m.priceId === value);
            if (picked) onChange({ tooOldPlan: picked.planId, tooOldPrice: picked.priceId });
          }}
        />
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </>
  );
}

type Extra =
  | "session"
  | "makeUps"
  | "who"
  | "ages"
  | "needs"
  | "pausing"
  | "trial"
  | "payDay"
  | "description"
  | "group"
  | "hide"
  | "comesWith"
  | "showAs";

export function PlanEditor({
  memberships,
  plan,
  plans = [],
  currency,
  leaving,
  pauseReasons = [],
  locations = [],
  backHref,
  proofsHref,
  recordHref,
  onBack,
  onSaved,
}: {
  memberships: Hooks;
  /** The plan open; left out, a new one. */
  plan?: StaffPlan | undefined;
  /** The business's plans: what someone too old for this one can move to, or a price's people be on. */
  plans?: readonly StaffPlan[];
  currency: string | null;
  /** Whether notice and leaving fees are switched on, and the cooling-off days, from the settings. */
  leaving: { on: boolean; coolingOffDays: number };
  /** The special reasons somebody can be paused for, by name. */
  pauseReasons?: readonly string[];
  /** The business's locations; empty while it has one, and then nothing here names them. */
  locations?: { id: string; name: string }[];
  backHref?: string | undefined;
  /** Where kinds of proof are kept. */
  proofsHref?: string | undefined;
  /** The plan's own record: its days, times and pauses. */
  recordHref?: string | undefined;
  onBack: () => void;
  onSaved: (form: PlanForm, status: PlanForm["status"], id: string) => void;
}) {
  const [form, setForm] = useState<PlanForm>(() => (plan ? formOf(plan) : blankPlan()));
  const [problems, setProblems] = useState<PlanProblems | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<Extra>>(new Set());
  const [someTypes, setSomeTypes] = useState(form.classTypes.length > 0);
  const save = memberships.useSavePlan();
  const classTypes = useChoices(memberships, "bookings.classtype");
  const services = useChoices(memberships, "bookings.service");
  const passTypes = useChoices(memberships, "memberships.passtype");
  const kinds = memberships.useProofKinds();
  const who: WhoChoices = {
    proofs: (kinds.data?.items ?? []).map((k) => ({ value: k.id, label: k.name })),
    plans: plans.filter((p) => p.id !== plan?.id).map((p) => ({ value: p.id, label: p.title })),
    proofsHref,
  };
  /** What a plan could need first: none where nothing here says what people have (stage 157). */
  const needsLists = memberships.useNeedsChoices().data?.lists ?? [];
  const body = useRef<HTMLDivElement>(null);
  const nameId = useId();

  const set = (change: Partial<PlanForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setProblems(null);
    setRefused(null);
  };
  const open = (extra: Extra) => setOpened((was) => new Set([...was, extra]));
  const shows: Record<Extra, boolean> = {
    who: opened.has("who") || form.who.whoCan.length > 0,
    // Two uses of one count (stage 182): a one to one may take two of the classes.
    session:
      form.sessions && form.uses !== "" && (opened.has("session") || form.sessionUses !== ""),
    makeUps: form.classes && (opened.has("makeUps") || !form.makeUps),
    ages: opened.has("ages") || form.agesFrom !== "" || form.agesTo !== "",
    needs: opened.has("needs") || form.needs !== null,
    pausing: opened.has("pausing") || form.pausing !== null,
    trial: opened.has("trial") || form.trialDays !== "",
    payDay: opened.has("payDay") || form.payDay !== null,
    description: opened.has("description") || form.summary !== "" || form.description !== "",
    group: opened.has("group") || form.group !== "",
    hide: opened.has("hide") || hidesPrices(form),
    comesWith: opened.has("comesWith") || form.comesWith.length > 0 || form.comesWithThing !== "",
    showAs: opened.has("showAs") || form.showAs !== "weeks",
  };
  const onSale = form.status === "on_sale";
  const byWeek = form.prices.some((p) => p.unit === "week");
  const byMonth = form.prices.some((p) => p.unit === "month" || p.unit === "year");

  async function saveAs(status: PlanForm["status"]) {
    const missing = problemsOf(form, status === "on_sale", leaving.on);
    setProblems(missing);
    setRefused(null);
    if (missing) {
      // The first thing to put right, once it is drawn as wrong.
      requestAnimationFrame(() => {
        const wrong = [
          ...(body.current?.querySelectorAll<HTMLElement>("[aria-invalid=true]") ?? []),
        ];
        // A choice is drawn twice, for a desk and a phone: the one that shows.
        (wrong.find((el) => el.getClientRects().length > 0) ?? wrong[0])?.focus();
      });
      return;
    }
    try {
      const saved = await save.mutateAsync(inputOf(form, status));
      onSaved(form, status, saved.planId);
    } catch (e) {
      setRefused(e instanceof Error && e.message ? e.message : t("gym.memberships.plans.notSaved"));
    }
  }

  const covers = [
    ...(form.classes ? ["classes"] : []),
    ...(form.sessions ? ["sessions"] : []),
    ...(form.includesOnline ? ["online"] : []),
  ];
  const includes: Choice[] = [
    { value: "classes", label: t("gym.memberships.plans.classes") },
    ...(services.length || form.sessions
      ? [{ value: "sessions", label: t("gym.memberships.plans.oneToOne") }]
      : []),
    { value: "online", label: t("gym.memberships.plans.online") },
  ];

  return (
    <div className="flex flex-col">
      <PageHeader
        title={plan ? plan.title : t("gym.memberships.plans.newPlan")}
        back={
          <PageBack
            href={backHref ?? "#"}
            onClick={(e) => {
              e.preventDefault();
              onBack();
            }}
          >
            <PageBackMark />
            {t("gym.memberships.plans.title")}
          </PageBack>
        }
        actions={
          onSale ? (
            <>
              <Button
                variant="outline"
                className="max-sm:h-11"
                disabled={save.isPending}
                onClick={() => void saveAs("retired")}
              >
                {t("gym.memberships.plans.stopSelling")}
              </Button>
              <Button
                className="max-sm:h-11"
                disabled={save.isPending}
                onClick={() => void saveAs("on_sale")}
              >
                {t("gym.memberships.plans.save")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                className="max-sm:h-11"
                disabled={save.isPending}
                onClick={() => void saveAs(form.status)}
              >
                {t(
                  form.status === "retired"
                    ? "gym.memberships.plans.save"
                    : "gym.memberships.plans.saveDraft",
                )}
              </Button>
              <Button
                className="max-sm:h-11"
                disabled={save.isPending}
                onClick={() => void saveAs("on_sale")}
              >
                {t("gym.memberships.plans.putOnSale")}
              </Button>
            </>
          )
        }
      />
      <div
        ref={body}
        className={cn(
          pageWidthClass("standard"),
          "grid gap-8 px-4 pt-5 pb-10 sm:px-6 desk:grid-cols-[minmax(0,1fr)_20rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          {refused ? <FieldError>{refused}</FieldError> : null}
          <Section>
            <Field className="w-full gap-2">
              <FieldLabel htmlFor={nameId}>{t("gym.memberships.plans.name")}</FieldLabel>
              <Input
                id={nameId}
                autoComplete="off"
                maxLength={200}
                aria-invalid={problems?.title ? true : undefined}
                value={form.title}
                onChange={(e) => set({ title: e.target.value })}
              />
              {problems?.title ? <FieldError>{problems.title}</FieldError> : null}
            </Field>
            <span className="text-sm font-medium">{t("gym.memberships.plans.includes")}</span>
            <Chips
              label={t("gym.memberships.plans.includes")}
              choices={includes}
              value={covers}
              onChange={(value) =>
                set({
                  // A plan pays for classes or sessions: taking the last away leaves classes.
                  classes: value.includes("classes") || !value.includes("sessions"),
                  sessions: value.includes("sessions"),
                  includesOnline: value.includes("online"),
                })
              }
            />
            <Sentence
              before={t("gym.memberships.plans.membersTake")}
              choices={usesChoices(form)}
              value={form.uses ? `${Number(form.uses)}:${form.per}` : UNLIMITED}
              onPick={(value) => {
                const [n, per] = value.split(":");
                set(
                  value === UNLIMITED
                    ? { uses: "" }
                    : { uses: n ?? "", per: per === "month" ? "month" : "week" },
                );
              }}
            />
            {form.classes && classTypes.length > 1 ? (
              <>
                <Sentence
                  before={t("gym.memberships.plans.of")}
                  choices={[
                    { value: "all", label: t("gym.memberships.plans.allTypes") },
                    { value: "some", label: t("gym.memberships.plans.someTypes") },
                  ]}
                  value={someTypes ? "some" : "all"}
                  onPick={(value) => {
                    setSomeTypes(value === "some");
                    if (value === "all") set({ classTypes: [] });
                  }}
                />
                {someTypes ? (
                  <Chips
                    label={t("gym.memberships.plans.classTypes")}
                    choices={classTypes}
                    value={form.classTypes}
                    onChange={(value) => set({ classTypes: value })}
                  />
                ) : null}
              </>
            ) : null}
            {form.sessions && services.length > 1 ? (
              <>
                <span className="text-sm font-medium">
                  {t("gym.memberships.plans.sessionsKinds")}
                </span>
                <Chips
                  label={t("gym.memberships.plans.sessionsKinds")}
                  choices={services}
                  value={form.services}
                  onChange={(value) => set({ services: value })}
                />
              </>
            ) : null}
            <WorksAt
              locations={locations}
              value={form}
              problem={problems?.locations}
              onChange={set}
            />
            {shows.session ? (
              <Sentence
                before={t("gym.memberships.passes.sessionTakes")}
                after={t("gym.memberships.passes.sessionTakesAfter")}
                choices={[...new Set([1, 2, 3, 4, 5, Number(form.sessionUses) || 1])]
                  .sort((a, b) => a - b)
                  .map((n) => ({ value: String(n), label: String(n) }))}
                value={form.sessionUses || "1"}
                onPick={(value) => {
                  open("session");
                  set({ sessionUses: value === "1" ? "" : value });
                }}
              />
            ) : null}
            {shows.makeUps ? (
              <SettingSentence
                control="switch"
                before={t("gym.memberships.passes.makeUps")}
                hasAfter={false}
                hasSays
                says={t("gym.memberships.passes.makeUpsSays")}
                switchProps={{
                  checked: form.makeUps,
                  onCheckedChange: (makeUps) => {
                    open("makeUps");
                    set({ makeUps });
                  },
                }}
              />
            ) : null}
            <div className="flex flex-wrap gap-x-4 empty:hidden">
              {!form.sessions || !form.uses || shows.session ? null : (
                <AddLink onClick={() => open("session")}>
                  {t("gym.memberships.passes.sessionTakesAdd")}
                </AddLink>
              )}
              {!form.classes || shows.makeUps ? null : (
                <AddLink onClick={() => open("makeUps")}>
                  {t("gym.memberships.passes.makeUpsAdd")}
                </AddLink>
              )}
            </div>
          </Section>

          <Section title={t("gym.memberships.plans.price")}>
            <div className="flex w-full flex-col gap-3">
              {form.prices.map((price, at) => (
                <PriceRow
                  key={price.key}
                  form={form}
                  price={price}
                  at={at}
                  currency={currency}
                  locations={locations}
                  problem={problems?.prices[price.key]}
                  who={who}
                  onChange={(change) => {
                    setForm((f) => withPrice(f, price.key, change));
                    setProblems(null);
                    setRefused(null);
                  }}
                  onRemove={
                    form.prices.length > 1
                      ? () => {
                          setForm((f) => withoutPrice(f, price.key));
                          setProblems(null);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
            {problems?.noPrice ? <FieldError>{problems.noPrice}</FieldError> : null}
            {shows.hide ? (
              <SettingSentence
                control="switch"
                before={t("gym.memberships.plans.hidePrice")}
                hasAfter={false}
                hasSays
                says={t("gym.memberships.plans.hidePriceSays")}
                switchProps={{
                  checked: hidesPrices(form),
                  onCheckedChange: (on) => {
                    open("hide");
                    set({ prices: form.prices.map((p) => ({ ...p, shown: !on })) });
                  },
                }}
              />
            ) : null}
            {shows.showAs ? (
              <Sentence
                before={t("gym.memberships.plans.showAsBefore")}
                choices={[
                  { value: "weeks", label: t("gym.memberships.plans.showAsWeeks") },
                  { value: "always", label: t("gym.memberships.plans.showAsAlways") },
                  { value: "never", label: t("gym.memberships.plans.showAsNever") },
                ]}
                value={form.showAs}
                onPick={(value) => {
                  open("showAs");
                  set({ showAs: value as ShowAs });
                }}
              />
            ) : null}
            <div className="flex flex-wrap gap-x-4">
              <AddLink
                onClick={() =>
                  setForm((f) => ({ ...f, prices: [...f.prices, newPrice(f.prices)] }))
                }
              >
                {t(
                  form.prices.length
                    ? "gym.memberships.plans.add"
                    : "gym.memberships.plans.addPrice",
                )}
              </AddLink>
              {shows.hide ? null : (
                <AddLink onClick={() => open("hide")}>
                  {t("gym.memberships.plans.hidePrice")}
                </AddLink>
              )}
              {shows.showAs ? null : (
                <AddLink onClick={() => open("showAs")}>
                  {t("gym.memberships.plans.showAsAdd")}
                </AddLink>
              )}
            </div>
            {plan?.members ? (
              <p className="text-sm text-muted-foreground">
                {plan.members === 1
                  ? t("gym.memberships.plans.heldByOne")
                  : t("gym.memberships.plans.heldBy", { count: plan.members })}
              </p>
            ) : null}
          </Section>

          <Section title={t("gym.memberships.plans.joining")}>
            <JoiningFees
              form={form}
              currency={currency}
              locations={locations}
              problems={problems?.fees}
              onChange={(fees) => set({ fees })}
            />
          </Section>
          {shows.comesWith ? (
            <Section title={t("gym.memberships.plans.comesWith")}>
              {passTypes.length ? (
                <>
                  <span className="text-sm font-medium">
                    {t("gym.memberships.plans.comesWithPasses")}
                  </span>
                  <Chips
                    label={t("gym.memberships.plans.comesWithPasses")}
                    choices={passTypes}
                    value={form.comesWith}
                    onChange={(comesWith) => {
                      open("comesWith");
                      set({ comesWith });
                    }}
                  />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t("gym.memberships.plans.comesWithNone")}
                </p>
              )}
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${nameId}-thing`}>
                  {t("gym.memberships.plans.comesWithThing")}
                </FieldLabel>
                <Input
                  id={`${nameId}-thing`}
                  maxLength={80}
                  aria-describedby={`${nameId}-thing-help`}
                  value={form.comesWithThing}
                  onChange={(e) => {
                    open("comesWith");
                    set({ comesWithThing: e.target.value });
                  }}
                />
                <FieldDescription id={`${nameId}-thing-help`}>
                  {t("gym.memberships.plans.comesWithThingSays")}
                </FieldDescription>
              </Field>
            </Section>
          ) : null}

          {shows.who ? (
            <Section title={t("gym.memberships.plans.who")}>
              <WhoPick
                value={form.who}
                onChange={(next) => {
                  open("who");
                  set({ who: { ...form.who, ...next } });
                }}
                {...who}
                problem={problems?.who ?? null}
              />
            </Section>
          ) : null}

          {shows.pausing ? (
            <Section title={t("gym.memberships.plans.pausing")}>
              <Pausing
                form={form}
                currency={currency}
                reasons={pauseReasons}
                problems={problems}
                onChange={(change) => {
                  open("pausing");
                  set(change);
                }}
              />
            </Section>
          ) : null}

          <Section title={t("gym.memberships.plans.cancelling")}>
            <Cancelling
              form={form}
              currency={currency}
              leaving={leaving}
              problems={problems}
              onChange={set}
            />
          </Section>

          {shows.ages ? (
            <Section title={t("gym.memberships.plans.ages")}>
              <Sentence
                before={t("gym.memberships.plans.youngest")}
                choices={[
                  { value: ANY_AGE, label: t("gym.memberships.plans.anyAge") },
                  ...agesUpTo(form.agesIn, form.agesFrom).map((n) => ({ value: n, label: n })),
                ]}
                value={form.agesFrom || ANY_AGE}
                onPick={(value) => {
                  open("ages");
                  set(withAges(form, { agesFrom: value === ANY_AGE ? "" : value }));
                }}
              />
              <Sentence
                before={t("gym.memberships.plans.oldest")}
                choices={[
                  { value: ANY_AGE, label: t("gym.memberships.plans.anyAge") },
                  ...agesUpTo(form.agesIn, form.agesTo)
                    .filter((n) => !form.agesFrom || Number(n) >= Number(form.agesFrom))
                    .map((n) => ({ value: n, label: n })),
                ]}
                value={form.agesTo || ANY_AGE}
                onPick={(value) => {
                  open("ages");
                  set(withAges(form, { agesTo: value === ANY_AGE ? "" : value }));
                }}
              />
              <Sentence
                before={t("gym.memberships.plans.agesIn")}
                choices={[
                  { value: "years", label: t("gym.memberships.plans.agesYears") },
                  { value: "months", label: t("gym.memberships.plans.agesMonths") },
                ]}
                value={form.agesIn}
                onPick={(value) => {
                  open("ages");
                  // 6 years is not 6 months: they are picked again.
                  set({
                    agesIn: value === "months" ? "months" : "years",
                    agesFrom: "",
                    agesTo: "",
                  });
                }}
              />
              {form.agesTo ? (
                <TooOldChoice
                  form={form}
                  plans={plans}
                  currency={currency}
                  problem={problems?.tooOld}
                  onChange={set}
                />
              ) : null}
            </Section>
          ) : null}

          {shows.needs ? (
            <Section title={t("gym.memberships.needs.first")}>
              <NeedsPick
                days={{ today: todayIn(), words: (day) => formatDay(day) }}
                lists={needsLists}
                value={form.needs}
                onChange={(needs) => {
                  open("needs");
                  set({ needs });
                }}
              />
              <p className="text-sm text-muted-foreground">{t("gym.memberships.needs.says")}</p>
            </Section>
          ) : null}

          {shows.trial ? (
            <Section title={t("gym.memberships.plans.trial")}>
              <Sentence
                before={t("gym.memberships.plans.trialBefore")}
                after={t("gym.memberships.plans.trialAfter")}
                choices={[
                  { value: "0", label: t("gym.memberships.plans.noDays") },
                  ...[...new Set([...TRIALS, Number(form.trialDays) || 7])]
                    .sort((a, b) => a - b)
                    .map((n) => ({
                      value: String(n),
                      label: t("gym.memberships.plans.trialDays", { count: n }),
                    })),
                ]}
                value={form.trialDays || "0"}
                onPick={(value) => {
                  open("trial");
                  set({ trialDays: value === "0" ? "" : value });
                }}
              />
            </Section>
          ) : null}

          {shows.payDay ? (
            <Section title={t("gym.memberships.plans.payDay")}>
              <Sentence
                before={t("gym.memberships.plans.payOn")}
                choices={[
                  { value: "settings", label: t("gym.memberships.plans.payOnSettings") },
                  { value: "joined", label: t("gym.memberships.plans.payOnJoined") },
                  { value: "shared", label: t("gym.memberships.plans.payOnShared") },
                ]}
                value={form.payDay ?? "settings"}
                onPick={(value) => {
                  open("payDay");
                  set(
                    value === "shared"
                      ? {
                          payDay: "shared",
                          payWeekday: form.payWeekday ?? "1",
                          payDate: form.payDate ?? 1,
                          payFirst: form.payFirst ?? "days",
                        }
                      : { payDay: value === "joined" ? "joined" : null },
                  );
                }}
              />
              {form.payDay === "shared" ? (
                <>
                  {byWeek ? (
                    <Sentence
                      before={t("gym.memberships.plans.payWeekday")}
                      choices={WEEKDAYS}
                      value={form.payWeekday ?? "1"}
                      onPick={(payWeekday) => set({ payWeekday })}
                    />
                  ) : null}
                  {byMonth ? (
                    <Sentence
                      before={t("gym.memberships.plans.payDate")}
                      choices={DATES}
                      value={String(form.payDate ?? 1)}
                      onPick={(value) => set({ payDate: Number(value) })}
                    />
                  ) : null}
                  <Sentence
                    before={t("gym.memberships.plans.payFirst")}
                    choices={[
                      { value: "days", label: t("gym.memberships.plans.payFirstDays") },
                      { value: "full", label: t("gym.memberships.plans.payFirstFull") },
                    ]}
                    value={form.payFirst ?? "days"}
                    onPick={(value) => set({ payFirst: value === "full" ? "full" : "days" })}
                  />
                </>
              ) : null}
            </Section>
          ) : null}

          {shows.description ? (
            <Section title={t("gym.memberships.plans.description")}>
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${nameId}-line`}>
                  {t("gym.memberships.plans.line")}
                </FieldLabel>
                <Input
                  id={`${nameId}-line`}
                  maxLength={300}
                  value={form.summary}
                  onChange={(e) => set({ summary: e.target.value })}
                />
              </Field>
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${nameId}-more`}>
                  {t("gym.memberships.plans.more")}
                </FieldLabel>
                <Textarea
                  id={`${nameId}-more`}
                  rows={3}
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              </Field>
            </Section>
          ) : null}

          {shows.group ? (
            <Section title={t("gym.memberships.plans.group")}>
              <Field className="w-full gap-2">
                <FieldLabel htmlFor={`${nameId}-group`}>
                  {t("gym.memberships.plans.groupIn")}
                </FieldLabel>
                <Input
                  id={`${nameId}-group`}
                  maxLength={60}
                  value={form.group}
                  onChange={(e) => set({ group: e.target.value })}
                />
              </Field>
            </Section>
          ) : null}

          <Section>
            <div className="flex flex-wrap gap-x-4">
              {shows.who ? null : (
                <AddLink onClick={() => open("who")}>{t("gym.memberships.plans.who")}</AddLink>
              )}
              {shows.ages ? null : (
                <AddLink onClick={() => open("ages")}>{t("gym.memberships.plans.ages")}</AddLink>
              )}
              {shows.needs || !needsLists.length ? null : (
                <AddLink onClick={() => open("needs")}>{t("gym.memberships.plans.needs")}</AddLink>
              )}
              {shows.pausing ? null : (
                <AddLink onClick={() => open("pausing")}>
                  {t("gym.memberships.plans.pausing")}
                </AddLink>
              )}
              {shows.payDay ? null : (
                <AddLink onClick={() => open("payDay")}>
                  {t("gym.memberships.plans.payDay")}
                </AddLink>
              )}
              {shows.comesWith ? null : (
                <AddLink onClick={() => open("comesWith")}>
                  {t("gym.memberships.plans.comesWithAdd")}
                </AddLink>
              )}
              {shows.trial ? null : (
                <AddLink onClick={() => open("trial")}>{t("gym.memberships.plans.trial")}</AddLink>
              )}
              {shows.description ? null : (
                <AddLink onClick={() => open("description")}>
                  {t("gym.memberships.plans.description")}
                </AddLink>
              )}
              {shows.group ? null : (
                <AddLink onClick={() => open("group")}>{t("gym.memberships.plans.group")}</AddLink>
              )}
            </div>
            {recordHref ? (
              <Button asChild variant="link" className="h-auto p-0 max-sm:min-h-11">
                <a href={recordHref}>{t("gym.memberships.plans.manageRecord")}</a>
              </Button>
            ) : null}
          </Section>
        </div>
        <aside className="desk:sticky desk:top-4 desk:self-start">
          <PlanPreview form={form} currency={currency} who={who} leavingOn={leaving.on} />
        </aside>
      </div>
    </div>
  );
}
