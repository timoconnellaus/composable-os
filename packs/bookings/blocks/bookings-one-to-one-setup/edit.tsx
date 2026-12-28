// One one to one being set up: its name, lengths and prices, who gives it, cancelling and what
// pays, with the rest behind a "+", and a member's phone beside it. Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "set-up-a-one-to-one"). Nothing changes until Save; the host
// checks every value and saves it all, or says what is wrong.

import type { ScreenLinks } from "@composable-os/client";
import { formatDay, todayIn } from "@composable-os/client";
import type { BookingsHooks, OneToOneSetup } from "@composable-os/pack-bookings/client";
import { shortPrice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { At, type AtDraft, type LocationHooks, priceOf, useDraftAt } from "./at-locations.tsx";
import { Cancelling } from "./cancelling.tsx";
import {
  blankLength,
  type Draft,
  type DraftLength,
  howLong,
  type Problems,
  problemsOf,
  saveOf,
} from "./draft.ts";
import { Preview } from "./preview.tsx";

/** What sits behind a "+" until it is wanted, or already holds something. */
type Extra =
  | "two"
  | "uses"
  | "memberPrice"
  | "costs"
  | "room"
  | "gap"
  | "times"
  | "members"
  | "video"
  | "needs"
  | "words"
  | "review";

const holds: Record<Extra, (d: Draft) => boolean> = {
  two: (d) => d.forTwo !== "no",
  uses: (d) => d.lengths.some((l) => l.uses !== "1"),
  memberPrice: (d) => d.lengths.some((l) => l.memberPrice),
  costs: (d) => d.staff.some((s) => s.extra),
  room: (d) => d.roomIds.length > 0,
  gap: (d) => d.gapAfter > 0,
  times: (d) => d.opensDays !== null || d.closesMinutes !== null,
  members: (d) => d.membersOnly,
  video: (d) => d.video,
  needs: (d) => d.needs !== null,
  words: (d) => Boolean(d.description),
  review: (d) => d.reviewWeeks !== null,
};
const EXTRAS = Object.keys(holds) as Extra[];

const DAYS = [7, 14, 28, 56, 90];
const BEFORE = [0, 60, 120, 240, 720, 1440, 2880];
const WEEKS = [2, 4, 5, 6, 8, 12, 26];
const GAPS = [0, 5, 10, 15, 30, 60];

/** The usual choices, with the one there is when it is not among them. */
const withNow = (choices: readonly number[], now: number) =>
  [...new Set([...choices, now])].sort((a, b) => a - b);

const beforeWords = (n: number) =>
  n ? t("gym.setUp.before", { time: howLong(n) }) : t("gym.setUp.starts");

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

const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button
    type="button"
    variant="ghost"
    className="-ml-3 w-fit text-primary-ink max-md:h-11"
    onClick={onClick}
  >
    <PlusIcon aria-hidden />
    {label}
  </Button>
);

export function EditOneToOne({
  bookings,
  links,
  setup,
  currency,
  start,
  onBack,
}: {
  bookings: Pick<BookingsHooks, "useOneToOneSave" | "useNeedsChoices"> & LocationHooks;
  links: ScreenLinks | undefined;
  setup: OneToOneSetup;
  currency: string | null;
  start: Draft;
  onBack: () => void;
}) {
  const save = bookings.useOneToOneSave();
  const choices = bookings.useNeedsChoices();
  /** What one could need: none where nothing here says what people have. */
  const lists = choices.data?.lists ?? [];
  const [draft, setDraft] = useState(start);
  /** As it was last saved; before that, as it was opened. */
  const [saved, setSaved] = useState(start);
  const [open, setOpen] = useState<readonly Extra[]>([]);
  const [problems, setProblems] = useState<Problems>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<{ words: string; undo: Draft | null; at: AtDraft } | null>(null);
  /** What differs at a location, saved with the rest. */
  const at = useDraftAt(bookings, start);
  const change = (values: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...values }));
    setProblems({});
    setFailed(null);
    setSaid(null);
  };
  const lengthAt = (key: string, values: Partial<DraftLength>) =>
    change({ lengths: draft.lengths.map((l) => (l.key === key ? { ...l, ...values } : l)) });
  const shown = (extra: Extra) => open.includes(extra) || holds[extra](draft);
  const title = draft.title.trim() || t("gym.setUp.new");
  const nameOf = (id: string) => setup.staffMembers.find((m) => m.id === id)?.name ?? "";

  async function store(
    next: Draft,
    nextAt: AtDraft,
    words: (online: boolean) => string,
    undo: Draft | null,
  ) {
    setFailed(null);
    const before = at.saved;
    let isSaved = false;
    try {
      const answer = await save.mutateAsync(saveOf(next));
      // What was new has an id now, so saving again changes it rather than making another.
      const kept = {
        ...next,
        serviceId: answer.serviceId,
        lengths: next.lengths.map((l, i) => ({ ...l, id: answer.lengthIds[i] ?? null })),
      };
      setDraft(kept);
      setSaved(kept);
      isSaved = true;
      await at.save(kept, nextAt);
      setSaid({
        at: before,
        words: words(answer.online),
        // A new one's undo closes it to customers; a change's puts back what was there.
        undo: undo && (undo.serviceId ? undo : { ...kept, online: false }),
      });
    } catch (error) {
      if (isSaved) {
        setFailed(t("gym.setUp.atNotSaved"));
        return;
      }
      const { code, message } = (error ?? {}) as { code?: string; message?: string };
      setFailed(code === "invalid_input" && message ? message : t("gym.setUp.notSaved"));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = {
      ...(at.badPrice ? { lengths: t("gym.setUp.badPrice") } : {}),
      ...problemsOf(draft, setup.defaults.lateMinutes),
    };
    setProblems(wrong);
    if (Object.keys(wrong).length || save.isPending) return;
    const opens = draft.online && !(saved.serviceId && saved.online);
    void store(draft, at.now, () => t(opens ? "gym.setUp.savedOnline" : "gym.setUp.saved"), saved);
  }

  const more = EXTRAS.filter(
    (extra) =>
      !shown(extra) &&
      !(extra === "room" && !setup.rooms.length) &&
      !(extra === "costs" && !draft.staff.length) &&
      !(extra === "needs" && !lists.length) &&
      !(extra === "review" && !setup.plans?.length),
  );
  const picked = draft.staff.map((s) => setup.staffMembers.find((m) => m.id === s.id));
  const noAccount = picked.filter((m) => m && !m.account).map((m) => m?.name);
  const direct = picked.filter((m) => m?.direct).map((m) => m?.name);
  const noHours = picked.filter((m) => m?.account && !m.hours).map((m) => m?.name);
  const opensDays = draft.opensDays ?? setup.defaults.opensDays;
  const closes = draft.closesMinutes ?? setup.defaults.closesMinutes;
  const late = draft.lateMinutes ?? setup.defaults.lateMinutes;
  /** Picking the business's own number follows it when it changes. */
  const own = (value: number, usual: number) => (value === usual ? null : value);
  const symbol = currencySign(currency);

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
              {t("gym.oneToOne.title")}
            </Button>
          </PageBack>
        }
        title={title}
        actions={
          <Button type="submit" className="max-md:h-11" disabled={save.isPending}>
            {t("gym.setUp.save")}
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
                  disabled={save.isPending}
                  onClick={() => {
                    if (said.undo)
                      void store(said.undo, said.at, () => t("gym.setUp.undone"), null);
                  }}
                >
                  {t("gym.app.undo")}
                </Button>
              ) : null}
            </div>
          ) : null}
          <Field need="required" missing={t("gym.setUp.nameMissing")}>
            <FieldLabel>{t("gym.setUp.name")}</FieldLabel>
            <Input
              className="max-md:h-11"
              maxLength={120}
              value={draft.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </Field>
          <Part label={t("gym.setUp.lengths")}>
            {draft.lengths.map((l, i) => {
              const nth = { nth: i + 1 };
              return (
                <div key={l.key} className="flex flex-wrap items-center gap-2 text-sm">
                  <Input
                    className="w-16 max-md:h-11"
                    inputMode="numeric"
                    aria-label={t("gym.setUp.minutesLabel", nth)}
                    value={l.minutes}
                    onChange={(e) => lengthAt(l.key, { minutes: e.target.value })}
                  />
                  <span>{t("gym.setUp.minFor", { symbol })}</span>
                  <Input
                    className="w-20 max-md:h-11"
                    inputMode="decimal"
                    aria-label={t("gym.setUp.priceLabel", nth)}
                    value={l.price}
                    onChange={(e) => lengthAt(l.key, { price: e.target.value })}
                  />
                  {draft.forTwo === "no" ? null : (
                    <>
                      <span>{t("gym.setUp.each", { symbol })}</span>
                      <Input
                        className="w-20 max-md:h-11"
                        inputMode="decimal"
                        placeholder={l.price}
                        aria-label={t("gym.setUp.eachLabel", nth)}
                        value={l.each}
                        onChange={(e) => lengthAt(l.key, { each: e.target.value })}
                      />
                      <span>{t("gym.setUp.eachAfter")}</span>
                    </>
                  )}
                  {shown("memberPrice") ? (
                    <>
                      <span>{t("gym.setUp.memberPriceBefore", { symbol })}</span>
                      <Input
                        className="w-24 max-md:h-11"
                        inputMode="decimal"
                        aria-label={t("gym.setUp.memberPriceLabel", nth)}
                        value={l.memberPrice}
                        onChange={(e) => lengthAt(l.key, { memberPrice: e.target.value })}
                      />
                      <span>{t("gym.setUp.memberPriceAfter")}</span>
                    </>
                  ) : null}
                  {shown("uses") ? (
                    <Pick
                      before={t("gym.setUp.usesBefore")}
                      after={t("gym.setUp.usesAfter")}
                      choices={[1, 2, 3, 4]}
                      value={Number(l.uses) || 1}
                      words={(count) => t("gym.setUp.sessions", { count })}
                      onPick={(uses) => lengthAt(l.key, { uses: String(uses) })}
                    />
                  ) : null}
                  {draft.lengths.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="max-md:size-11"
                      aria-label={t("gym.setUp.removeLength", nth)}
                      onClick={() =>
                        change({ lengths: draft.lengths.filter((o) => o.key !== l.key) })
                      }
                    >
                      <XIcon aria-hidden />
                    </Button>
                  ) : null}
                  <At
                    at={at}
                    whose={priceOf(draft, l.key)}
                    field="price"
                    label={t("gym.setUp.priceLabel", nth)}
                    usual={l.price}
                    onChange={() => change({})}
                  >
                    {(there) => (
                      <>
                        <span>{symbol}</span>
                        <Input
                          className="w-24 max-md:h-11"
                          inputMode="decimal"
                          aria-label={there.label}
                          value={there.value}
                          onChange={(e) => there.set(e.target.value)}
                        />
                      </>
                    )}
                  </At>
                </div>
              );
            })}
            {problems.lengths ? <FieldError>{problems.lengths}</FieldError> : null}
            {draft.lengths.length < 8 ? (
              <Plus
                label={t("gym.setUp.addLength")}
                onClick={() => change({ lengths: [...draft.lengths, blankLength()] })}
              />
            ) : null}
            {shown("two") ? (
              <>
                <SettingLine>
                  <span>{t("gym.setUp.twoFor")}</span>
                  <SettingChoice
                    aria-label={t("gym.setUp.twoFor")}
                    value={draft.forTwo}
                    onValueChange={(forTwo) => change({ forTwo: forTwo as Draft["forTwo"] })}
                  >
                    <SelectItem value="no">{t("gym.setUp.twoNo")}</SelectItem>
                    <SelectItem value="may">{t("gym.setUp.twoMay")}</SelectItem>
                    <SelectItem value="only">{t("gym.setUp.twoOnly")}</SelectItem>
                  </SettingChoice>
                </SettingLine>
                {draft.forTwo === "no" ? null : (
                  <SettingSentence
                    control="switch"
                    before={t("gym.setUp.pairSplit")}
                    hasAfter={false}
                    switchProps={{
                      checked: draft.pairSplit,
                      onCheckedChange: (pairSplit: boolean) => change({ pairSplit }),
                    }}
                  />
                )}
              </>
            ) : null}
          </Part>
          <Part label={t("gym.setUp.whoGives")}>
            {setup.staffMembers.length ? (
              <Picker
                label={t("gym.setUp.whoGives")}
                options={setup.staffMembers.map((m) => ({ value: m.id, label: m.name }))}
                value={draft.staff.map((s) => s.id)}
                onValueChange={(ids) =>
                  change({
                    staff: ids.map(
                      (id) => draft.staff.find((s) => s.id === id) ?? { id, extra: "" },
                    ),
                  })
                }
              />
            ) : (
              <p className="text-muted-foreground text-sm">{t("gym.setUp.noStaff")}</p>
            )}
            {shown("costs")
              ? draft.staff.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span>{t("gym.setUp.costs", { name: nameOf(s.id), symbol })}</span>
                    <Input
                      className="w-24 max-md:h-11"
                      inputMode="decimal"
                      aria-label={t("gym.setUp.costsLabel", { name: nameOf(s.id) })}
                      value={s.extra}
                      onChange={(e) =>
                        change({
                          staff: draft.staff.map((o) =>
                            o.id === s.id ? { ...o, extra: e.target.value } : o,
                          ),
                        })
                      }
                    />
                    <span>{t("gym.setUp.moreEach")}</span>
                  </div>
                ))
              : null}
            {problems.staff ? <FieldError>{problems.staff}</FieldError> : null}
            {setup.staffMembers.length && !draft.staff.length ? (
              <p className="text-muted-foreground text-sm">{t("gym.setUp.nobodyYet")}</p>
            ) : null}
            {direct.length ? (
              <p className="text-muted-foreground text-sm">
                {t("gym.setUp.payDirect", { names: direct.join(", "), count: direct.length })}
              </p>
            ) : null}
            {noAccount.length ? (
              <Warning
                words={t("gym.setUp.noAccount", {
                  names: noAccount.join(", "),
                  count: noAccount.length,
                })}
              />
            ) : null}
            {noHours.length ? (
              <Warning
                words={t("gym.setUp.noHours", { names: noHours.join(", "), count: noHours.length })}
              />
            ) : null}
          </Part>
          <Part label={t("gym.setUp.cancelling")}>
            <Cancelling
              cancel={draft.cancel}
              late={late}
              symbol={symbol}
              words={beforeWords}
              onChange={(values) => change({ cancel: { ...draft.cancel, ...values } })}
              onLate={(n) => change({ lateMinutes: own(n, setup.defaults.lateMinutes) })}
            />
            <At
              at={at}
              whose="service"
              field="lateMinutes"
              label={t("gym.setUp.cancelling")}
              usual={late}
              onChange={() => change({})}
            >
              {(there) => (
                <Pick
                  before={t("gym.setUp.freeUntil")}
                  choices={BEFORE}
                  value={there.value}
                  words={beforeWords}
                  onPick={there.set}
                />
              )}
            </At>
            {problems.cancel ? <FieldError>{problems.cancel}</FieldError> : null}
            <SettingSentence
              control="switch"
              before={t("gym.setUp.freeOnUs")}
              hasAfter={false}
              hasSays
              says={t("gym.setUp.freeOnUsSays")}
              switchProps={{
                checked: draft.freeOnUs,
                onCheckedChange: (freeOnUs: boolean) => change({ freeOnUs }),
              }}
            />
          </Part>
          <Part label={t("gym.setUp.booking")}>
            <SettingSentence
              control="switch"
              before={t("gym.setUp.online")}
              hasAfter={false}
              switchProps={{
                checked: draft.online,
                onCheckedChange: (online: boolean) => change({ online }),
              }}
            />
            <At
              at={at}
              whose="service"
              field="notHere"
              label={t("gym.setUp.offered")}
              usual={true}
              onChange={() => change({})}
            >
              {() => <span>{t("gym.setUp.notHere")}</span>}
            </At>
            <SettingSentence
              control="switch"
              before={t("gym.oneToOne.payThere")}
              hasAfter={false}
              hasSays
              says={t("gym.setUp.payThereSays")}
              switchProps={{
                checked: draft.payThere,
                onCheckedChange: (payThere: boolean) => change({ payThere }),
              }}
            />
            <SettingSentence
              control="switch"
              before={t("gym.setUp.coachWeekly")}
              hasAfter={false}
              hasSays
              says={t("gym.setUp.coachWeeklySays")}
              switchProps={{
                checked: draft.coachWeekly,
                onCheckedChange: (coachWeekly: boolean) => change({ coachWeekly }),
              }}
            />
            {shown("members") ? (
              <SettingSentence
                control="switch"
                before={t("gym.setUp.membersOnly")}
                hasAfter={false}
                hasSays
                says={t("gym.setUp.membersOnlySays")}
                switchProps={{
                  checked: draft.membersOnly,
                  onCheckedChange: (membersOnly: boolean) => change({ membersOnly }),
                }}
              />
            ) : null}
            {shown("times") ? (
              <>
                <Pick
                  before={t("gym.setUp.opens")}
                  after={t("gym.setUp.ahead")}
                  choices={DAYS}
                  value={opensDays}
                  words={(count) => t("gym.setUp.days", { count })}
                  onPick={(n) => change({ opensDays: own(n, setup.defaults.opensDays) })}
                />
                <At
                  at={at}
                  whose="service"
                  field="opensDays"
                  label={t("gym.setUp.opens")}
                  usual={opensDays}
                  onChange={() => change({})}
                >
                  {(there) => (
                    <Pick
                      before={t("gym.setUp.opens")}
                      after={t("gym.setUp.ahead")}
                      choices={DAYS}
                      value={there.value}
                      words={(count) => t("gym.setUp.days", { count })}
                      onPick={there.set}
                    />
                  )}
                </At>
                <Pick
                  before={t("gym.setUp.closes")}
                  choices={BEFORE}
                  value={closes}
                  words={beforeWords}
                  onPick={(n) => change({ closesMinutes: own(n, setup.defaults.closesMinutes) })}
                />
                <At
                  at={at}
                  whose="service"
                  field="closesMinutes"
                  label={t("gym.setUp.closes")}
                  usual={closes}
                  onChange={() => change({})}
                >
                  {(there) => (
                    <Pick
                      before={t("gym.setUp.closes")}
                      choices={BEFORE}
                      value={there.value}
                      words={beforeWords}
                      onPick={there.set}
                    />
                  )}
                </At>
              </>
            ) : null}
            {shown("gap") ? (
              <Pick
                before={t("gym.setUp.keep")}
                after={t("gym.setUp.freeAfter")}
                choices={GAPS}
                value={draft.gapAfter}
                words={(count) => t("gym.setUp.minutes", { count })}
                onPick={(gapAfter) => change({ gapAfter })}
              />
            ) : null}
          </Part>
          {shown("room") && setup.rooms.length ? (
            <Part label={t("gym.setUp.room")}>
              <Picker
                label={t("gym.setUp.room")}
                options={setup.rooms.map((r) => ({ value: r.id, label: r.name }))}
                value={draft.roomIds}
                onValueChange={(roomIds) => change({ roomIds })}
              />
              <p className="text-muted-foreground text-sm">{t("gym.setUp.roomSays")}</p>
            </Part>
          ) : null}
          {shown("video") ? (
            <Part label={t("gym.setUp.video")}>
              <SettingSentence
                control="switch"
                before={t("gym.setUp.byVideo")}
                hasAfter={false}
                switchProps={{
                  checked: draft.video,
                  onCheckedChange: (video: boolean) => change({ video }),
                }}
              />
              {draft.video ? (
                <Field need="optional">
                  <FieldLabel>{t("gym.setUp.videoLink")}</FieldLabel>
                  <Input
                    className="max-md:h-11"
                    type="url"
                    maxLength={500}
                    value={draft.videoLink}
                    onChange={(e) => change({ videoLink: e.target.value })}
                  />
                </Field>
              ) : null}
              {problems.video ? <FieldError>{problems.video}</FieldError> : null}
            </Part>
          ) : null}
          {shown("needs") ? (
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
          {shown("review") && setup.plans ? (
            <Part label={t("gym.setUp.review")}>
              <Pick
                before={t("gym.setUp.reviewEvery")}
                after={t("gym.setUp.reviewFor")}
                choices={WEEKS}
                value={draft.reviewWeeks ?? 5}
                words={(count) => t("gym.setUp.reviewWeeks", { count })}
                onPick={(reviewWeeks) => change({ reviewWeeks })}
              />
              <Picker
                label={t("gym.setUp.review")}
                options={setup.plans.map((p) => ({ value: p.id, label: p.name }))}
                value={draft.reviewPlans}
                onValueChange={(reviewPlans) => change({ reviewPlans })}
              />
              {problems.review ? <FieldError>{problems.review}</FieldError> : null}
              <p className="text-muted-foreground text-sm">{t("gym.setUp.reviewSays")}</p>
              <Button
                type="button"
                variant="link"
                className="h-auto w-fit p-0 max-md:min-h-11"
                onClick={() => {
                  setOpen((all) => all.filter((e) => e !== "review"));
                  change({ reviewWeeks: null, reviewPlans: [] });
                }}
              >
                {t("gym.setUp.noReview")}
              </Button>
            </Part>
          ) : null}
          {shown("words") ? (
            <Field need="optional">
              <FieldLabel>{t("gym.setUp.words")}</FieldLabel>
              <Textarea
                maxLength={2000}
                value={draft.description}
                onChange={(e) => change({ description: e.target.value })}
              />
            </Field>
          ) : null}
          {more.length ? (
            <Part label={t("gym.setUp.more")}>
              <div className="flex flex-wrap gap-x-5">
                {more.map((extra) => (
                  <Plus
                    key={extra}
                    label={t(`gym.setUp.add.${extra}`)}
                    onClick={() => {
                      setOpen((all) => [...all, extra]);
                      // Asked for by name: what is behind it is turned on.
                      if (extra === "video") change({ video: true });
                      if (extra === "members") change({ membersOnly: true });
                      if (extra === "two") change({ forTwo: "may" });
                      if (extra === "review") change({ reviewWeeks: 5 });
                    }}
                  />
                ))}
              </div>
            </Part>
          ) : null}
          {links && saved.serviceId ? (
            <Button asChild variant="link" className="h-auto w-fit p-0 max-md:min-h-11">
              <a href={links.record("bookings.service", saved.serviceId)}>
                {t("gym.setUp.photoAndMore")}
              </a>
            </Button>
          ) : null}
        </div>
        <Preview draft={draft} setup={setup} currency={currency} />
      </div>
    </Form>
  );
}

function Warning({ words }: { words: string }) {
  return (
    <Alert variant="warning">
      <AlertDescription>{words}</AlertDescription>
    </Alert>
  );
}

/** "$", or nothing until the business has a currency. */
function currencySign(currency: string | null): string {
  if (!currency) return "";
  return shortPrice(0, currency).replace(/[\d\s.,]/g, "");
}
