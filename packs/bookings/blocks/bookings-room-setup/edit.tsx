// One room being set up: its name, whether members book it and how, when it is open, what it costs
// and its rules, with a member's phone beside it. Follows the owner's drawing
// (.kim/mockups/gym/plans/gym.html, "New room"). Nothing changes until Save; the host checks every
// value and saves it, or says what is wrong.

import type { ScreenLinks } from "@composable-os/client";
import { formatDay, todayIn } from "@composable-os/client";
import {
  ADULT_ANY,
  ADULT_UNDER,
  adultMostWords,
  adultUnderWords,
  shortPrice,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { XIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { AgesPick } from "../ui-ages-pick/ages-pick.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { WeekdayButtons } from "../ui-weekly-times/weekly-times.tsx";
import {
  blankHours,
  type Draft,
  minutesOf,
  newLength,
  ownHoursOf,
  type Problems,
  problemsOf,
  saveOf,
  USUAL_LENGTHS,
} from "./draft.ts";
import { Preview } from "./preview.tsx";
import { Plus, Prices } from "./prices.tsx";
import type { PlanHooks, RoomPlan, RoomSetupHooks } from "./setup.tsx";

/** What is picked for "no limit", which a list holds as words. */
const ANY = 0;
/** What is picked to follow the business's own setting. */
const USUAL = -1;
const PEOPLE = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 30];
const FREE_AFTER = [0, 5, 10, 15, 20, 30, 60, 90];
const AHEAD = [1, 2, 7, 14, 28, 56, 90];
const BEFORE = [0, 60, 120, 240, 720, 1440, 2880];
const OFTEN = [1, 2, 3, ANY];
const OFTEN_WEEK = [1, 2, 3, 4, 5, 7, ANY];
const USES = [1, 2, 3, 4, 5, 7, 10, ANY];

/** The usual choices, with the one there is when it is not among them; no limit last. */
const withNow = (choices: readonly number[], now: number) => {
  const any = choices.at(-1) === ANY;
  const all = [...new Set([...choices, now])].sort((a, b) => a - b);
  return any ? [...all.filter((n) => n !== ANY), ANY] : all;
};

const count = (n: number) => t("gym.setUp.minutes", { count: n });

/** "12 hours", "2 days", "45 minutes": how long before, in the largest whole unit. */
function howLong(minutes: number): string {
  if (minutes >= 2880 && minutes % 1440 === 0)
    return t("gym.setUp.days", { count: minutes / 1440 });
  if (minutes >= 60 && minutes % 60 === 0) return t("gym.setUp.hours", { count: minutes / 60 });
  return count(minutes);
}

/** A sentence with a number to pick in it. */
function Pick({
  before,
  after,
  choices,
  value,
  words,
  onPick,
}: {
  before: string;
  after?: string;
  choices: readonly number[];
  value: number;
  words: (value: number) => string;
  onPick: (value: number) => void;
}) {
  return (
    <SettingSentence
      before={before}
      hasAfter={Boolean(after)}
      {...(after ? { after } : {})}
      value={words(value)}
      selectTriggerProps={{
        value: String(value),
        onValueChange: (next: string) => onPick(Number(next)),
      }}
      selectTriggerChildren={withNow(choices, value).map((n) => (
        <SelectItem key={n} value={String(n)}>
          {words(n)}
        </SelectItem>
      ))}
    />
  );
}

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="mb-2">
        {label}
      </FieldLegend>
      {children}
    </FieldSet>
  );
}

const often = (n: number) =>
  n === ANY ? t("gym.roomSetUp.anyNumber") : t("gym.roomSetUp.times", { count: n });

export function EditRoom({
  bookings,
  memberships,
  links,
  plans,
  setsHours,
  currency,
  locations,
  start,
  mediaUrl,
  onBack,
}: {
  bookings: RoomSetupHooks;
  memberships?: PlanHooks;
  links?: ScreenLinks;
  /** Every plan, or null where there are none to say. */
  plans: readonly RoomPlan[] | null;
  setsHours: boolean;
  currency: string | null;
  /** The locations it can be at; none while there is one. */
  locations: readonly { id: string; name: string }[];
  start: Draft;
  mediaUrl?: (id: string, width: number) => string;
  onBack: () => void;
}) {
  const id = useId();
  const save = bookings.useRoomSave();
  const saveHours = bookings.useRoomHoursSave?.();
  const savePlans = memberships?.useRoomPlansSave();
  const choices = bookings.useNeedsChoices();
  /** What it could need: none where nothing here says what people have. */
  const lists = choices.data?.lists ?? [];
  const [draft, setDraft] = useState(start);
  /** As it was last saved; before that, as it was opened. */
  const [saved, setSaved] = useState(start);
  const [problems, setProblems] = useState<Problems>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<{ words: string; undo: Draft | null } | null>(null);
  const [another, setAnother] = useState<string | null>(null);
  const busy = Boolean(save.isPending || saveHours?.isPending || savePlans?.isPending);
  const change = (values: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...values }));
    setProblems({});
    setFailed(null);
    setSaid(null);
  };
  const symbol = currency ? shortPrice(0, currency).replace(/[\d\s.,]/g, "") : "";
  const offered = (plans ?? []).filter(
    (p) => p.onSale || draft.plans.some((mine) => mine.id === p.id),
  );
  const planNames = draft.plans.flatMap(
    (mine) => plans?.find((p) => p.id === mine.id)?.title ?? [],
  );

  /** The room, then its hours and its plans: each says so when it was not saved. */
  async function store(next: Draft, words: string, undo: Draft | null) {
    setFailed(null);
    let kept: Draft;
    try {
      const answer = await save.mutateAsync(saveOf(next));
      // What was new has an id now, so saving again changes it rather than making another.
      kept = {
        ...next,
        roomId: answer.roomId,
        lengths: next.lengths.map((l, i) => ({ ...l, id: answer.lengthIds[i] ?? null })),
      };
      setDraft(kept);
    } catch (error) {
      const { code, message } = (error ?? {}) as { code?: string; message?: string };
      setFailed(code && message ? message : t("gym.roomSetUp.notSaved"));
      return;
    }
    const roomId = kept.roomId as string;
    if (kept.hours === "own" && saveHours && setsHours) {
      try {
        await saveHours.mutateAsync({
          things: [{ object: "bookings.room", id: roomId, as: "own", own: ownHoursOf(kept) }],
        });
      } catch (error) {
        const { code, message } = (error ?? {}) as { code?: string; message?: string };
        return setFailed(
          code === "validation_failed" && message ? message : t("gym.roomSetUp.hoursNotSaved"),
        );
      }
    }
    if (savePlans && plans && JSON.stringify(kept.plans) !== JSON.stringify(saved.plans)) {
      try {
        await savePlans.mutateAsync({ roomId, plans: kept.plans });
      } catch {
        return setFailed(t("gym.roomSetUp.plansNotSaved"));
      }
    }
    setSaved(kept);
    // A new one's undo closes it to members; a change's puts back what was there.
    setSaid({ words, undo: undo && (undo.roomId ? undo : { ...kept, bookable: false }) });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = problemsOf(draft);
    setProblems(wrong);
    if (Object.keys(wrong).length || !draft.name.trim() || busy) return;
    const opens = draft.bookable && !(saved.roomId && saved.bookable);
    void store(draft, t(opens ? "gym.roomSetUp.savedOpen" : "gym.setUp.saved"), saved);
  }

  const lengthsOf = (minutes: readonly number[]) =>
    change({
      lengths: [...new Set(minutes)]
        .sort((a, b) => a - b)
        .map((n) => draft.lengths.find((l) => l.minutes === n) ?? newLength(n)),
    });
  const addAnother = () => {
    const minutes = minutesOf(another ?? "");
    if (minutes === null) return setProblems({ lengths: t("gym.roomSetUp.badLength") });
    lengthsOf([...draft.lengths.map((l) => l.minutes), minutes]);
    setAnother(null);
  };
  const lengthChoices = withNow(USUAL_LENGTHS, 30).concat(
    draft.lengths.map((l) => l.minutes).filter((n) => !USUAL_LENGTHS.includes(n)),
  );

  return (
    <Form onSubmit={submit}>
      <PageHeader
        back={
          <PageBack asChild>
            <Button
              type="button"
              variant="ghost"
              size="inline"
              className="font-normal hover:bg-transparent"
              onClick={onBack}
            >
              <PageBackMark />
              {t("gym.room.title")}
            </Button>
          </PageBack>
        }
        title={draft.name.trim() || t("gym.roomSetUp.add")}
        actions={
          <Button type="submit" className="max-md:h-11" disabled={busy}>
            {t("gym.roomSetUp.save")}
          </Button>
        }
      />
      <div className="flex flex-col gap-8 px-4 py-4 sm:px-6 lg:flex-row">
        <div className="grid w-full max-w-3xl content-start gap-6">
          {failed ? <FieldError>{failed}</FieldError> : null}
          {said ? (
            <div
              role="status"
              className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-4 py-1 text-sm"
            >
              {said.words}
              {said.undo ? (
                <Button
                  type="button"
                  variant="link"
                  className="max-md:h-11"
                  disabled={busy}
                  onClick={() => {
                    if (said.undo) void store(said.undo, t("gym.setUp.undone"), null);
                  }}
                >
                  {t("gym.app.undo")}
                </Button>
              ) : null}
            </div>
          ) : null}
          <Field need="required" missing={t("gym.roomSetUp.nameMissing")}>
            <FieldLabel>{t("gym.roomSetUp.name")}</FieldLabel>
            <Input
              className="max-md:h-11"
              maxLength={120}
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </Field>
          {locations.length ? (
            <Field>
              <FieldLabel htmlFor={`${id}-where`}>{t("gym.oneToOne.location")}</FieldLabel>
              <Select
                value={draft.location ?? ""}
                onValueChange={(location) => change({ location })}
              >
                <SelectTrigger id={`${id}-where`} className="max-md:min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <SettingSentence
            control="switch"
            before={t("gym.roomSetUp.bookable")}
            hasAfter={false}
            switchProps={{
              checked: draft.bookable,
              onCheckedChange: (bookable: boolean) => change({ bookable }),
            }}
          />
          {draft.bookable ? (
            <Part label={t("gym.roomSetUp.booking")}>
              <Pick
                before={t("gym.roomSetUp.booked")}
                choices={[0, 1]}
                value={draft.byPlace ? 1 : 0}
                words={(n) => t(n ? "gym.roomSetUp.byPlace" : "gym.roomSetUp.whole")}
                onPick={(n) => change({ byPlace: n === 1 })}
              />
              <Pick
                before={t("gym.roomSetUp.people")}
                after={t("gym.roomSetUp.peopleAfter", { count: draft.most })}
                choices={PEOPLE}
                value={draft.most}
                words={String}
                onPick={(most) => change({ most })}
              />
              <div className="grid gap-2 py-1">
                <span id={`${id}-long`} className="text-sm">
                  {t("gym.oneToOne.howLong")}
                </span>
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  spacing={1}
                  className="flex-wrap"
                  aria-labelledby={`${id}-long`}
                  value={draft.lengths.map((l) => String(l.minutes))}
                  onValueChange={(next: string[]) => lengthsOf(next.map(Number))}
                >
                  {lengthChoices.map((n) => (
                    <ToggleGroupItem
                      key={n}
                      value={String(n)}
                      className="px-3 max-md:min-h-11 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background"
                    >
                      {t("gym.roomSetUp.min", { count: n })}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {another === null ? (
                  <Plus label={t("gym.roomSetUp.addLength")} onClick={() => setAnother("")} />
                ) : (
                  <div className="flex items-center gap-2">
                    <Input
                      className="w-24 max-md:h-11"
                      inputMode="numeric"
                      aria-label={t("gym.roomDay.minutesLong")}
                      value={another}
                      onChange={(e) => setAnother(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        addAnother();
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="max-md:h-11"
                      onClick={addAnother}
                    >
                      {t("gym.roomSetUp.addOwnLength")}
                    </Button>
                  </div>
                )}
                {problems.lengths ? <FieldError>{problems.lengths}</FieldError> : null}
              </div>
              <Pick
                before={t("gym.roomSetUp.start")}
                choices={[15, 30, 60]}
                value={draft.step}
                words={count}
                onPick={(n) => change({ step: n as Draft["step"] })}
              />
              <Pick
                before={t("gym.setUp.keep")}
                after={t("gym.setUp.freeAfter")}
                choices={FREE_AFTER}
                value={draft.keepFree}
                words={(n) => (n ? count(n) : t("gym.roomSetUp.noTime"))}
                onPick={(keepFree) => change({ keepFree })}
              />
            </Part>
          ) : null}
          <Part label={t("gym.roomSetUp.hours")}>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={1}
              className="flex-wrap"
              aria-label={t("gym.roomSetUp.hours")}
              value={draft.hours}
              onValueChange={(next: string) => next && change({ hours: next as Draft["hours"] })}
            >
              {(
                [
                  ["business", "gym.roomSetUp.hoursBusiness"],
                  ["staffed", "gym.roomSetUp.hoursStaffed"],
                  ["own", "gym.roomSetUp.hoursOwn"],
                ] as const
              ).map(([value, words]) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="px-3 max-md:min-h-11 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background"
                >
                  {t(words)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {draft.hours === "own" && setsHours ? (
              <OwnHours draft={draft} problem={problems.hours} onChange={change} />
            ) : null}
          </Part>
          {draft.bookable ? (
            <Part label={t("gym.roomSetUp.price")}>
              {offered.length ? (
                <div className="grid gap-2">
                  <span className="text-sm">{t("gym.roomSetUp.free")}</span>
                  <Picker
                    label={t("gym.roomSetUp.free")}
                    options={offered.map((p) => ({ value: p.id, label: p.title }))}
                    value={draft.plans.map((p) => p.id)}
                    onValueChange={(ids) =>
                      change({
                        plans: ids.map(
                          (planId) =>
                            draft.plans.find((p) => p.id === planId) ?? {
                              id: planId,
                              uses: plans?.find((p) => p.id === planId)?.uses ?? null,
                            },
                        ),
                      })
                    }
                  />
                  {draft.plans.map((mine) => (
                    <Pick
                      key={mine.id}
                      before={t("gym.roomSetUp.planUses", {
                        plan: plans?.find((p) => p.id === mine.id)?.title ?? "",
                      })}
                      after={t("gym.roomSetUp.planUsesAfter")}
                      choices={USES}
                      value={mine.uses ?? ANY}
                      words={(n) => (n === ANY ? t("gym.roomSetUp.anyRooms") : String(n))}
                      onPick={(n) =>
                        change({
                          plans: draft.plans.map((p) =>
                            p.id === mine.id ? { ...p, uses: n === ANY ? null : n } : p,
                          ),
                        })
                      }
                    />
                  ))}
                </div>
              ) : null}
              <Prices
                draft={draft}
                symbol={symbol}
                onChange={change}
                problem={
                  problems.prices || problems.times ? (
                    <FieldError>{problems.prices ?? problems.times}</FieldError>
                  ) : null
                }
              />
              <SettingSentence
                control="switch"
                before={t("gym.roomSetUp.payThere")}
                hasAfter={false}
                hasSays
                says={t("gym.roomSetUp.payThereSays")}
                switchProps={{
                  checked: draft.payThere,
                  onCheckedChange: (payThere: boolean) => change({ payThere }),
                }}
              />
            </Part>
          ) : null}
          {draft.bookable ? (
            <Part label={t("gym.roomSetUp.rules")}>
              <Pick
                before={t("gym.roomSetUp.ahead")}
                after={t("gym.roomSetUp.aheadAfter")}
                choices={AHEAD}
                value={draft.aheadDays}
                words={(n) => t("gym.setUp.days", { count: n })}
                onPick={(aheadDays) => change({ aheadDays })}
              />
              <Pick
                before={t("gym.roomSetUp.day")}
                after={t("gym.roomSetUp.dayAfter")}
                choices={OFTEN}
                value={draft.mostDay ?? ANY}
                words={often}
                onPick={(n) => change({ mostDay: n === ANY ? null : n })}
              />
              <Pick
                before={t("gym.roomSetUp.week")}
                after={t("gym.roomSetUp.weekAfter")}
                choices={OFTEN_WEEK}
                value={draft.mostWeek ?? ANY}
                words={often}
                onPick={(n) => change({ mostWeek: n === ANY ? null : n })}
              />
              <SettingSentence
                control="switch"
                before={t("gym.roomSetUp.backToBack")}
                hasAfter={false}
                switchProps={{
                  checked: draft.backToBack,
                  onCheckedChange: (backToBack: boolean) => change({ backToBack }),
                }}
              />
              <Pick
                before={t("gym.roomSetUp.cancel")}
                choices={BEFORE}
                value={draft.changeMinutes}
                words={(n) =>
                  n ? t("gym.setUp.before", { time: howLong(n) }) : t("gym.setUp.starts")
                }
                onPick={(changeMinutes) => change({ changeMinutes })}
              />
              <AgesPick value={draft.ages} onChange={(ages) => change({ ages })} />
              <Pick
                before={t("gym.adult.rule.under")}
                after={t("gym.adult.rule.underAfter")}
                choices={[USUAL, ...ADULT_UNDER, ANY]}
                value={draft.adultUnder ?? USUAL}
                words={(n) => adultUnderWords(n === USUAL ? null : n)}
                onPick={(n) => change({ adultUnder: n === USUAL ? null : n })}
              />
              {draft.adultUnder ? (
                <>
                  <Pick
                    before={t("gym.adult.rule.most")}
                    after={t("gym.adult.rule.mostAfter")}
                    choices={[USUAL, 1, 2, 3, 4, ADULT_ANY]}
                    value={draft.adultMost ?? USUAL}
                    words={(n) => adultMostWords(n === USUAL ? null : n)}
                    onPick={(n) => change({ adultMost: n === USUAL ? null : n })}
                  />
                  <Pick
                    before={t("gym.adult.rule.place")}
                    choices={[USUAL, 1, ANY]}
                    value={draft.adultPlace === null ? USUAL : Number(draft.adultPlace === "place")}
                    words={(n) =>
                      t(
                        n === USUAL
                          ? "gym.adult.rule.placeUsual"
                          : n
                            ? "gym.adult.rule.needsPlace"
                            : "gym.adult.rule.justStays",
                      )
                    }
                    onPick={(n) =>
                      change({ adultPlace: n === USUAL ? null : n ? "place" : "stays" })
                    }
                  />
                </>
              ) : null}
              <Field need="optional" className="gap-1.5">
                <FieldLabel>{t("gym.adult.rule.tick")}</FieldLabel>
                <Input
                  className="max-md:h-11"
                  maxLength={300}
                  placeholder={t("gym.adult.rule.tickSuch")}
                  value={draft.tick}
                  onChange={(e) => change({ tick: e.target.value })}
                />
              </Field>
            </Part>
          ) : null}
          {draft.bookable && (lists.length || draft.needs) ? (
            <Part label={t("gym.setUp.needs")}>
              <NeedsPick
                days={{ today: todayIn(), words: (day) => formatDay(day) }}
                lists={lists}
                value={draft.needs}
                onChange={(needs) => change({ needs })}
              />
              <p className="text-muted-foreground text-sm">{t("gym.setUp.needsSays")}</p>
            </Part>
          ) : null}
          <Field need="optional">
            <FieldLabel>{t("gym.roomSetUp.addAbout")}</FieldLabel>
            <Textarea
              maxLength={2000}
              value={draft.about}
              onChange={(e) => change({ about: e.target.value })}
            />
          </Field>
          {links && saved.roomId ? (
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Button asChild variant="link" className="h-auto w-fit p-0 max-md:min-h-11">
                <a href={links.record("bookings.room", saved.roomId)}>{t("gym.roomSetUp.photo")}</a>
              </Button>
              <Button asChild variant="link" className="h-auto w-fit p-0 max-md:min-h-11">
                <a href={links.screen("roomDay", saved.roomId)}>{t("gym.roomSetUp.seeDay")}</a>
              </Button>
            </div>
          ) : null}
        </div>
        <Preview draft={draft} currency={currency} plans={planNames} mediaUrl={mediaUrl} />
      </div>
    </Form>
  );
}

/** The room's own week: the days, and from when to when. */
function OwnHours({
  draft,
  problem,
  onChange,
}: {
  draft: Draft;
  problem: string | undefined;
  onChange: (values: Partial<Draft>) => void;
}) {
  const at = (key: string, values: Partial<Draft["own"][number]>) =>
    onChange({ own: draft.own.map((h) => (h.key === key ? { ...h, ...values } : h)) });
  return (
    <div className="grid gap-3">
      {draft.own.map((h, i) => (
        <fieldset
          key={h.key}
          aria-label={t("gym.roomSetUp.hoursRow", { nth: i + 1 })}
          className="grid gap-2 rounded-md border p-3"
        >
          <WeekdayButtons
            label={t("gym.roomSetUp.hoursRow", { nth: i + 1 })}
            value={h.days}
            onChange={(days) => at(h.key, { days })}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Input
              type="time"
              className="w-34 max-md:h-11"
              aria-label={t("gym.roomDay.from")}
              value={h.from}
              onChange={(e) => at(h.key, { from: e.target.value })}
            />
            <span>{t("gym.roomDay.until").toLowerCase()}</span>
            <Input
              type="time"
              className="w-34 max-md:h-11"
              aria-label={t("gym.roomDay.until")}
              value={h.to}
              onChange={(e) => at(h.key, { to: e.target.value })}
            />
            {draft.own.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto max-md:size-11"
                aria-label={t("gym.roomSetUp.removeHours", { nth: i + 1 })}
                onClick={() => onChange({ own: draft.own.filter((x) => x.key !== h.key) })}
              >
                <XIcon aria-hidden />
              </Button>
            ) : null}
          </div>
        </fieldset>
      ))}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Plus
        label={t("gym.roomSetUp.addHours")}
        onClick={() =>
          onChange({
            own: [...draft.own, { ...blankHours()[0], days: [] } as Draft["own"][number]],
          })
        }
      />
    </div>
  );
}
