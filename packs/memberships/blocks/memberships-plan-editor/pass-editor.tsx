// The pass editor (stage 182): what a pass gives and costs, what it works on, how long it lasts and
// from when, with the member's own pass beside it, live. What a gym rarely sets sits behind a "+"
// link until it is opened or holds something. It holds what is typed (the pack's passes.ts), and
// saves it with `x.memberships.savePassType`; what may be sold and when a pass ends is the host's.
//
// Drawn from the mock-up .kim/mockups/gym/passes/gym.html, "New pass".
import { formatDay, formatMinuteOfDay, todayIn } from "@composable-os/client";
import {
  blankPass,
  type MembershipsHooks,
  type PassForm,
  type PassProblems,
  passFormOf,
  passInputOf,
  passProblems,
  type StaffPlan,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useId, useRef, useState } from "react";
import { AgesPick } from "../ui-ages-pick/ages-pick.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";
import {
  PageBack,
  PageBackMark,
  PageHeader,
  pageWidthClass,
} from "../ui-page-layout/page-layout.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { cn } from "../ui-utils/utils.ts";
import { WhoPick } from "../ui-who-pick/who-pick.tsx";
import { AmountInput } from "./amount-input.tsx";
import { PassPreview } from "./pass-preview.tsx";
import { AddLink, Section, useChoices, WorksAt } from "./plan-editor.tsx";
import { Chips, type Choice, Sentence } from "./sentence.tsx";

type Hooks = Pick<
  MembershipsHooks,
  "useSavePassType" | "usePlanChoices" | "useProofKinds" | "useNeedsChoices"
>;
type Status = PassForm["status"];

const NONE = "none";
const LASTS = [1, 3, 7, 10, 14, 21, 30, 60, 90, 120, 180, 365];
const WITHIN = [1, 2, 3, 6, 12];
const AHEAD = [7, 14, 30, 60, 90];
const AGAIN = [1, 3, 6, 12, 24];
const SESSION_TAKES = [1, 2, 3, 4, 5];
const WEEKDAYS: Choice[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, at) => ({
  value: String(at + 1),
  label,
}));

/** Numbers to choose from, with the one it has though the list leaves it out. */
const numbers = (usual: readonly number[], held: string, label: (n: number) => string): Choice[] =>
  [...new Set([...usual, ...(held ? [Number(held)] : [])])]
    .sort((a, b) => a - b)
    .map((n) => ({ value: String(n), label: label(n) }));

const inDays = (n: number) =>
  t(n === 1 ? "gym.memberships.passes.day" : "gym.memberships.passes.days", { count: n });
const inMonths = (n: number) =>
  t(n === 1 ? "gym.memberships.passes.month" : "gym.memberships.passes.months", { count: n });

/** Half hours from 5 am to 11 pm, and one it has between them. */
const times = (held: number | null): Choice[] => [
  { value: NONE, label: t("gym.memberships.passes.anyHour") },
  ...[...new Set([...Array.from({ length: 37 }, (_, at) => 300 + at * 30), held ?? 300])]
    .sort((a, b) => a - b)
    .map((n) => ({ value: String(n), label: formatMinuteOfDay(n) })),
];

function Pick({
  label,
  choices,
  value,
  onPick,
}: {
  label: string;
  choices: readonly Choice[];
  value: string;
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice
      aria-label={label}
      value={value}
      onValueChange={onPick}
      shown={choices.find((c) => c.value === value)?.label}
    >
      {choices.map((c) => (
        <SelectItem key={c.value} value={c.value}>
          {c.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

/** "Works on [these class types]": all of them, or the ones chosen. */
function Which({
  before,
  all,
  some,
  label,
  choices,
  value,
  onChange,
}: {
  before: string;
  all: string;
  some: string;
  label: string;
  choices: readonly Choice[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [picking, setPicking] = useState(value.length > 0);
  if (choices.length < 2 && !value.length) return null;
  return (
    <>
      <Sentence
        before={before}
        choices={[
          { value: "all", label: all },
          { value: "some", label: some },
        ]}
        value={picking ? "some" : "all"}
        onPick={(next) => {
          setPicking(next === "some");
          if (next === "all") onChange([]);
        }}
      />
      {picking ? <Chips label={label} choices={choices} value={value} onChange={onChange} /> : null}
    </>
  );
}

type Extra = "times" | "session" | "suggest" | "one" | "who" | "needs" | "description";

export function PassEditor({
  memberships,
  pass,
  plans,
  currency,
  locations = [],
  backHref,
  proofsHref,
  recordHref,
  onBack,
  onSaved,
}: {
  memberships: Hooks;
  /** The pass type open; left out, a new one. */
  pass?: { id: string; values: Record<string, unknown> } | undefined;
  /** The business's plans: what to suggest when it ends, or who can have it. */
  plans: readonly StaffPlan[];
  currency: string | null;
  /** The business's locations; empty while it has one, and then nothing here names them. */
  locations?: { id: string; name: string }[];
  backHref?: string | undefined;
  proofsHref?: string | undefined;
  recordHref?: string | undefined;
  onBack: () => void;
  onSaved: (name: string, was: Status, status: Status) => void;
}) {
  const [form, setForm] = useState<PassForm>(() => (pass ? passFormOf(pass) : blankPass()));
  const [problems, setProblems] = useState<PassProblems | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<Extra>>(new Set());
  const save = memberships.useSavePassType();
  const classTypes = useChoices(memberships, "bookings.classtype");
  const services = useChoices(memberships, "bookings.service");
  const rooms = useChoices(memberships, "bookings.room");
  const kinds = memberships.useProofKinds();
  const needsLists = memberships.useNeedsChoices().data?.lists ?? [];
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  // One from before starts the minute it is bought: offered only to the pass that has it.
  const [fromBefore] = useState(form.starts === null);

  const set = (change: Partial<PassForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setProblems(null);
    setRefused(null);
  };
  const open = (extra: Extra) => setOpened((was) => new Set([...was, extra]));
  const { endless } = form;
  const later = form.starts !== null && form.starts !== "bought";
  const shows: Record<Extra, boolean> = {
    times:
      opened.has("times") ||
      form.weekdays.length > 0 ||
      form.fromMinute !== null ||
      form.untilMinute !== null,
    session: form.sessions && !endless && (opened.has("session") || form.sessionUses !== ""),
    suggest: opened.has("suggest") || form.suggestPlan !== null,
    one: opened.has("one") || form.onePerPerson,
    who: opened.has("who") || form.who.whoCan.length > 0,
    needs: opened.has("needs") || form.needs !== null,
    description: opened.has("description") || form.summary !== "" || form.description !== "",
  };
  const onPlans = plans
    .filter((p) => p.status === "on_sale" || p.id === form.suggestPlan)
    .map((p) => ({ value: p.id, label: p.title }));

  async function saveAs(status: Status) {
    const missing = passProblems(form);
    setProblems(missing);
    setRefused(null);
    if (missing) {
      requestAnimationFrame(() =>
        body.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
      );
      return;
    }
    try {
      await save.mutateAsync(passInputOf(form, status));
      onSaved(form.title.trim(), form.status, status);
    } catch (e) {
      setRefused(
        e instanceof Error && e.message ? e.message : t("gym.memberships.passes.notSaved"),
      );
    }
  }

  const covers = [
    ...(form.classes ? ["classes"] : []),
    ...(form.sessions ? ["sessions"] : []),
    ...(form.rooms ? ["rooms"] : []),
  ];
  const works: Choice[] = [
    { value: "classes", label: t("gym.memberships.plans.classes") },
    ...(services.length || form.sessions
      ? [{ value: "sessions", label: t("gym.memberships.plans.oneToOne") }]
      : []),
    ...(rooms.length || form.rooms
      ? [{ value: "rooms", label: t("gym.memberships.passes.rooms") }]
      : []),
  ];
  const onSale = form.status === "on_sale";

  return (
    <div className="flex flex-col">
      <PageHeader
        title={pass ? String(pass.values.title ?? "") : t("gym.memberships.passes.new")}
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
          <>
            <Button
              variant="outline"
              className="max-sm:h-11"
              disabled={save.isPending}
              onClick={() => void saveAs(onSale ? "retired" : form.status)}
            >
              {t(
                onSale
                  ? "gym.memberships.plans.stopSelling"
                  : form.status === "retired"
                    ? "gym.memberships.plans.save"
                    : "gym.memberships.plans.saveDraft",
              )}
            </Button>
            <Button
              className="max-sm:h-11"
              disabled={save.isPending}
              onClick={() => void saveAs("on_sale")}
            >
              {t(onSale ? "gym.memberships.plans.save" : "gym.memberships.plans.putOnSale")}
            </Button>
          </>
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
              <FieldLabel htmlFor={id}>{t("gym.memberships.passes.name")}</FieldLabel>
              <Input
                id={id}
                className="max-sm:h-11"
                autoComplete="off"
                maxLength={200}
                aria-invalid={problems?.title ? true : undefined}
                value={form.title}
                onChange={(e) => set({ title: e.target.value })}
              />
              {problems?.title ? <FieldError>{problems.title}</FieldError> : null}
            </Field>
          </Section>

          <Section title={t("gym.memberships.passes.thePass")}>
            <SettingLine>
              {endless ? (
                <span>{t("gym.memberships.passes.unlimitedFor")}</span>
              ) : (
                <>
                  <Input
                    className="w-20 tabular-nums max-sm:h-11"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label={t("gym.memberships.passes.visitsLabel")}
                    aria-invalid={problems?.uses ? true : undefined}
                    aria-describedby={problems?.uses ? `${id}-uses` : undefined}
                    value={form.uses}
                    onChange={(e) => set({ uses: e.target.value })}
                  />
                  <span>{t("gym.memberships.passes.visits")}</span>
                </>
              )}
              <AmountInput
                label={t("gym.memberships.passes.priceLabel")}
                currency={currency}
                value={form.price}
                errorId={problems?.price ? `${id}-price` : undefined}
                onChange={(price) => set({ price })}
              />
            </SettingLine>
            {problems?.uses ? <FieldError id={`${id}-uses`}>{problems.uses}</FieldError> : null}
            {problems?.price ? <FieldError id={`${id}-price`}>{problems.price}</FieldError> : null}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 max-sm:min-h-11"
              onClick={() =>
                set(
                  endless
                    ? { endless: false, uses: form.uses || "10" }
                    : { endless: true, days: form.days || "1" },
                )
              }
            >
              {t(endless ? "gym.memberships.passes.setNumber" : "gym.memberships.passes.setDays")}
            </Button>

            {works.length > 1 ? (
              <>
                <span className="text-sm font-medium">{t("gym.memberships.passes.worksOn")}</span>
                <Chips
                  label={t("gym.memberships.passes.worksOn")}
                  choices={works}
                  value={covers}
                  onChange={(value) =>
                    // It pays for something: taking the last away leaves it.
                    value.length
                      ? set({
                          classes: value.includes("classes"),
                          sessions: value.includes("sessions"),
                          rooms: value.includes("rooms"),
                        })
                      : undefined
                  }
                />
              </>
            ) : null}
            {form.classes ? (
              <Which
                before={t("gym.memberships.plans.of")}
                all={t("gym.memberships.plans.allTypes")}
                some={t("gym.memberships.plans.someTypes")}
                label={t("gym.memberships.plans.classTypes")}
                choices={classTypes}
                value={form.classTypes}
                onChange={(value) => set({ classTypes: value })}
              />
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
            {form.rooms ? (
              <Which
                before={t("gym.memberships.passes.fromRooms")}
                all={t("gym.memberships.passes.allRooms")}
                some={t("gym.memberships.passes.someRooms")}
                label={t("gym.memberships.passes.rooms")}
                choices={rooms}
                value={form.roomIds}
                onChange={(value) => set({ roomIds: value })}
              />
            ) : null}

            <WorksAt
              locations={locations}
              value={form}
              problem={problems?.locations}
              onChange={set}
            />

            <SettingLine>
              <span>{t("gym.memberships.passes.lasts")}</span>
              <Pick
                label={t("gym.memberships.passes.lasts")}
                choices={[
                  ...numbers(LASTS, form.days, inDays),
                  ...(endless || later
                    ? []
                    : [{ value: NONE, label: t("gym.memberships.passes.untilUsed") }]),
                ]}
                value={form.days || NONE}
                onPick={(value) => set({ days: value === NONE ? "" : value })}
              />
              {form.days ? (
                <>
                  <span>{t("gym.memberships.passes.from")}</span>
                  <Pick
                    label={t("gym.memberships.passes.from")}
                    choices={[
                      ...(["bought", "booking", "visit", "staff"] as const).map((value) => ({
                        value,
                        label: t(`gym.memberships.passes.from.${value}`),
                      })),
                      ...(fromBefore
                        ? [{ value: NONE, label: t("gym.memberships.passes.from.moment") }]
                        : []),
                    ]}
                    value={form.starts ?? NONE}
                    onPick={(value) =>
                      set({
                        starts: value === NONE ? null : (value as NonNullable<PassForm["starts"]>),
                        firstDayAhead: value === "bought" ? form.firstDayAhead : "",
                      })
                    }
                  />
                </>
              ) : null}
            </SettingLine>
            {problems?.days ? <FieldError>{problems.days}</FieldError> : null}
            {later ? (
              <Sentence
                before={t("gym.memberships.passes.startWithin")}
                choices={[
                  ...numbers(WITHIN, form.startWithin, inMonths),
                  { value: NONE, label: t("gym.memberships.passes.anyTime") },
                ]}
                value={form.startWithin || NONE}
                onPick={(value) => set({ startWithin: value === NONE ? "" : value })}
              />
            ) : null}
          </Section>

          <Section title={t("gym.memberships.passes.more")}>
            {form.days && form.starts === "bought" ? (
              <>
                <SettingSentence
                  control="switch"
                  before={t("gym.memberships.passes.pick")}
                  hasAfter={false}
                  hasSays
                  says={t("gym.memberships.passes.pickSays")}
                  switchProps={{
                    checked: form.firstDayAhead !== "",
                    onCheckedChange: (on) => set({ firstDayAhead: on ? "30" : "" }),
                  }}
                />
                {form.firstDayAhead ? (
                  <Sentence
                    before={t("gym.memberships.passes.pickAhead")}
                    after={t("gym.memberships.passes.pickAheadAfter")}
                    choices={numbers(AHEAD, form.firstDayAhead, inDays)}
                    value={form.firstDayAhead}
                    onPick={(firstDayAhead) => set({ firstDayAhead })}
                  />
                ) : null}
              </>
            ) : null}
            {form.classes ? (
              <SettingSentence
                control="switch"
                before={t("gym.memberships.passes.makeUps")}
                hasAfter={false}
                hasSays
                says={t("gym.memberships.passes.makeUpsSays")}
                switchProps={{
                  checked: form.makeUps,
                  onCheckedChange: (makeUps) => set({ makeUps }),
                }}
              />
            ) : null}
            {shows.session ? (
              <Sentence
                before={t("gym.memberships.passes.sessionTakes")}
                after={t("gym.memberships.passes.sessionTakesAfter")}
                choices={numbers(SESSION_TAKES, form.sessionUses, String)}
                value={form.sessionUses || "1"}
                onPick={(value) => {
                  open("session");
                  set({ sessionUses: value === "1" ? "" : value });
                }}
              />
            ) : null}
            {shows.suggest ? (
              <Sentence
                before={t("gym.memberships.passes.suggestBefore")}
                choices={[{ value: NONE, label: t("gym.memberships.passes.noPlan") }, ...onPlans]}
                value={form.suggestPlan ?? NONE}
                onPick={(value) => {
                  open("suggest");
                  set({ suggestPlan: value === NONE ? null : value });
                }}
              />
            ) : null}
            {shows.one ? (
              <SettingSentence
                control="switch"
                before={t("gym.memberships.passes.oneEach")}
                hasAfter={false}
                hasSays
                says={t("gym.memberships.passes.oneEachSays")}
                switchProps={{
                  checked: form.onePerPerson,
                  onCheckedChange: (onePerPerson) => {
                    open("one");
                    set({ onePerPerson });
                  },
                }}
              />
            ) : null}
            {form.onePerPerson ? (
              <Sentence
                before={t("gym.memberships.passes.again")}
                choices={[
                  { value: NONE, label: t("gym.memberships.passes.againNever") },
                  ...numbers(AGAIN, form.onceEvery, (count) =>
                    count === 1
                      ? t("gym.memberships.passes.againMonth")
                      : t("gym.memberships.passes.againAfter", { count }),
                  ),
                ]}
                value={form.onceEvery || NONE}
                onPick={(value) => set({ onceEvery: value === NONE ? "" : value })}
              />
            ) : null}
            <div className="flex flex-wrap gap-x-4">
              {shows.times ? null : (
                <AddLink onClick={() => open("times")}>{t("gym.memberships.passes.times")}</AddLink>
              )}
              {!form.sessions || endless || shows.session ? null : (
                <AddLink onClick={() => open("session")}>
                  {t("gym.memberships.passes.sessionTakesAdd")}
                </AddLink>
              )}
              {shows.suggest || !form.days || !onPlans.length ? null : (
                <AddLink onClick={() => open("suggest")}>
                  {t("gym.memberships.passes.suggest")}
                </AddLink>
              )}
              {shows.one ? null : (
                <AddLink onClick={() => open("one")}>{t("gym.memberships.passes.oneEach")}</AddLink>
              )}
              {shows.who ? null : (
                <AddLink onClick={() => open("who")}>{t("gym.memberships.plans.who")}</AddLink>
              )}
              {shows.needs || !needsLists.length ? null : (
                <AddLink onClick={() => open("needs")}>{t("gym.memberships.plans.needs")}</AddLink>
              )}
              {shows.description ? null : (
                <AddLink onClick={() => open("description")}>
                  {t("gym.memberships.plans.description")}
                </AddLink>
              )}
            </div>
            <AgesPick
              value={
                form.agesFrom === null && form.agesTo === null
                  ? null
                  : { from: form.agesFrom, to: form.agesTo, in: form.agesIn }
              }
              onChange={(ages) =>
                set({
                  agesFrom: ages?.from ?? null,
                  agesTo: ages?.to ?? null,
                  agesIn: ages?.in ?? "years",
                })
              }
              className="-ml-3"
            />
          </Section>

          {shows.times ? (
            <Section title={t("gym.memberships.passes.timesTitle")}>
              <Chips
                label={t("gym.memberships.passes.timesTitle")}
                choices={WEEKDAYS}
                value={form.weekdays}
                onChange={(weekdays) => {
                  open("times");
                  set({ weekdays: weekdays.length === 7 ? [] : weekdays });
                }}
              />
              <SettingLine>
                <span>{t("gym.memberships.passes.fromTime")}</span>
                <Pick
                  label={t("gym.memberships.passes.fromTime")}
                  choices={times(form.fromMinute)}
                  value={form.fromMinute === null ? NONE : String(form.fromMinute)}
                  onPick={(value) => {
                    open("times");
                    set({ fromMinute: value === NONE ? null : Number(value) });
                  }}
                />
                <span>{t("gym.memberships.passes.untilTime")}</span>
                <Pick
                  label={t("gym.memberships.passes.untilTime")}
                  choices={times(form.untilMinute)}
                  value={form.untilMinute === null ? NONE : String(form.untilMinute)}
                  onPick={(value) => {
                    open("times");
                    set({ untilMinute: value === NONE ? null : Number(value) });
                  }}
                />
              </SettingLine>
              {form.rooms ? (
                <p className="text-sm text-muted-foreground">
                  {t("gym.memberships.passes.timesNotRooms")}
                </p>
              ) : null}
              {problems?.times ? <FieldError>{problems.times}</FieldError> : null}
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
                proofs={(kinds.data?.items ?? []).map((k) => ({ value: k.id, label: k.name }))}
                plans={plans.map((p) => ({ value: p.id, label: p.title }))}
                proofsHref={proofsHref}
                problem={problems?.who ?? null}
              />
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

          {shows.description ? (
            <Section title={t("gym.memberships.plans.description")}>
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${id}-line`}>{t("gym.memberships.plans.line")}</FieldLabel>
                <Input
                  id={`${id}-line`}
                  maxLength={300}
                  value={form.summary}
                  onChange={(e) => {
                    open("description");
                    set({ summary: e.target.value });
                  }}
                />
              </Field>
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${id}-more`}>{t("gym.memberships.plans.more")}</FieldLabel>
                <Textarea
                  id={`${id}-more`}
                  rows={3}
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) => {
                    open("description");
                    set({ description: e.target.value });
                  }}
                />
              </Field>
            </Section>
          ) : null}

          {pass ? (
            <Section>
              <p className="text-sm text-muted-foreground">
                {t("gym.memberships.passes.heldSays")}
              </p>
              {recordHref ? (
                <Button asChild variant="link" className="h-auto p-0 max-sm:min-h-11">
                  <a href={recordHref}>{t("gym.memberships.passes.manageRecord")}</a>
                </Button>
              ) : null}
            </Section>
          ) : null}
        </div>
        <aside className="desk:sticky desk:top-4 desk:self-start">
          <PassPreview form={form} currency={currency} />
        </aside>
      </div>
    </div>
  );
}
