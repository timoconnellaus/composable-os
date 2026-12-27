// The challenge editor (stage 184): what counts, for how long, who can join, what it costs and
// what they get, as sentences on one page, with what members see beside it. What is rarely set sits
// behind a "+" link. It holds what is typed (the pack's challenge-form.ts) and saves it whole; what
// is refused is the host's. Drawn from the mock-up
// .kim/mockups/gym/community/gym-screens.html, "New challenge".
import { formatMajor } from "@composable-os/client";
import {
  type ChallengeForm,
  type ChallengeInput,
  type ChallengeProblems,
  COUNTS,
  challengeInput,
  challengeProblems,
  LENGTHS,
  lengthWords,
  nounOf,
  PRIZES,
  previewOf,
  refusalOf,
  UNITS,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { CheckIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { AgesPick } from "../ui-ages-pick/ages-pick.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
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
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { WhoPick } from "../ui-who-pick/who-pick.tsx";
import { ChallengePreview } from "./challenge-preview.tsx";

export type Choice = { value: string; label: string };
/** What there is to pick from; a list is empty where its pack is off. */
export interface Choices {
  classTypes: readonly Choice[];
  tests: readonly Choice[];
  programs: readonly Choice[];
  plans: readonly Choice[];
  proofs: readonly Choice[];
  pictures: readonly Choice[];
}

const NONE = "none";
const ANY = "any";
const SOME = "some";
const OWN_DAY = "day";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** A choice in a sentence, named for a screen reader. */
function Pick({
  label,
  value,
  choices,
  wrong = false,
  disabled = false,
  onPick,
}: {
  label: string;
  value: string;
  choices: readonly Choice[];
  wrong?: boolean;
  disabled?: boolean;
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice
      aria-label={label}
      aria-invalid={wrong}
      disabled={disabled}
      value={value}
      onValueChange={onPick}
    >
      {choices.map((one) => (
        <SelectItem key={one.value} value={one.value}>
          {one.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

function Typed({
  label,
  value,
  wrong = false,
  disabled = false,
  wide = false,
  onChange,
}: {
  label: string;
  value: string;
  wrong?: boolean;
  disabled?: boolean;
  wide?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      className={cn("phone:h-11", wide ? "w-64 max-w-full" : "w-20")}
      inputMode={wide ? undefined : "decimal"}
      autoComplete="off"
      maxLength={wide ? 120 : 10}
      aria-label={label}
      aria-invalid={wrong ? true : undefined}
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Day({
  label,
  value,
  wrong = false,
  onChange,
}: {
  label: string;
  value: string;
  wrong?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      type="date"
      className="w-auto phone:h-11"
      aria-label={label}
      aria-invalid={wrong ? true : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Switched({
  label,
  says,
  on,
  onChange,
}: {
  label: string;
  says?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <SettingSentence
      control="switch"
      className="w-full"
      before={label}
      hasAfter={false}
      {...(says ? { hasSays: true, says } : {})}
      switchProps={{ checked: on, onCheckedChange: onChange }}
    />
  );
}

type Extra = "about" | "picture" | "joinUntil" | "program";

export function ChallengeEditor({
  community,
  start,
  fixed,
  ways,
  choices,
  currency,
  back,
  onSaved,
}: {
  community: {
    useSaveChallenge(): {
      mutateAsync(input: ChallengeInput): Promise<{ id: string; onHome: boolean }>;
      isPending: boolean;
    };
  };
  start: ChallengeForm;
  /** Someone is in it: what counts stays as it is. */
  fixed: boolean;
  /** What this business can count. */
  ways: readonly string[];
  choices: Choices;
  currency: string | null;
  back: { href: string | undefined; onBack: () => void };
  onSaved: (id: string, words: string) => void;
}) {
  const [form, setForm] = useState(start);
  const [problems, setProblems] = useState<ChallengeProblems | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<Extra>>(new Set());
  const [someTypes, setSomeTypes] = useState(start.classTypes.length > 0);
  const [leaving, setLeaving] = useState(false);
  const save = community.useSaveChallenge();
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  const busy = save.isPending;
  const onHome = form.phase !== "draft";
  const symbol = formatMajor(0, currency).replace(/[\d.,\s]/g, "") || "$";

  const set = (change: Partial<ChallengeForm>) => {
    setForm((was) => ({ ...was, ...change }));
    setProblems(null);
    setRefused(null);
  };
  const shows = (extra: Extra, held: unknown) => opened.has(extra) || Boolean(held);
  const show = (extra: Extra) => setOpened((was) => new Set([...was, extra]));

  async function saveAs(live: boolean) {
    const missing = challengeProblems(form, live || onHome);
    setProblems(missing);
    setRefused(null);
    if (missing) {
      // The first thing to put right, once it is drawn as wrong.
      requestAnimationFrame(() =>
        body.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
      );
      return;
    }
    const name = form.name.trim();
    try {
      const made = await save.mutateAsync(challengeInput(form, live));
      onSaved(
        made.id,
        live && !onHome
          ? t("community.staffChallenges.isOnHome", { name })
          : t("community.staffChallenges.saved", { name }),
      );
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }

  const unit = form.unit || null;
  const noun =
    form.counts === "log" && !unit
      ? ""
      : nounOf({ counts: form.counts, unit }, Number(form.target));
  const changed = JSON.stringify(form) !== JSON.stringify(start);
  const goBack = () => (changed ? setLeaving(true) : back.onBack());
  const problem = (field: keyof ChallengeProblems) =>
    problems?.[field] ? <FieldError>{problems[field]}</FieldError> : null;

  return (
    <div className="flex flex-col">
      <PageHeader
        title={start.challengeId ? start.name : t("community.staffChallenges.new")}
        back={
          <PageBack
            href={back.href ?? "#"}
            onClick={(e) => {
              e.preventDefault();
              goBack();
            }}
          >
            <PageBackMark />
            {t("community.staffChallenges.title")}
          </PageBack>
        }
        actions={
          <>
            {onHome ? null : (
              <Button
                variant="outline"
                className="phone:h-11"
                disabled={busy}
                onClick={() => void saveAs(false)}
              >
                {t("community.staffChallenges.saveDraft")}
              </Button>
            )}
            <Button className="phone:h-11" disabled={busy} onClick={() => void saveAs(true)}>
              {onHome
                ? t("community.staffChallenges.save")
                : t("community.staffChallenges.putOnHome")}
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
          <Field className="w-full gap-2">
            <FieldLabel htmlFor={`${id}-name`}>{t("community.staffChallenges.name")}</FieldLabel>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              className="phone:h-11"
              maxLength={80}
              aria-invalid={problems?.name ? true : undefined}
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
            {problem("name")}
          </Field>

          <Section title={t("community.challenges.whatCounts")}>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              className="flex-wrap"
              aria-label={t("community.challenges.whatCounts")}
              disabled={fixed}
              value={form.counts}
              onValueChange={(next) => next && set({ counts: next as ChallengeForm["counts"] })}
            >
              {COUNTS.filter((one) => ways.includes(one.value) || one.value === form.counts).map(
                (one) => (
                  <ToggleGroupItem
                    key={one.value}
                    value={one.value}
                    className="rounded-full px-3.5 phone:h-11"
                  >
                    {one.label}
                  </ToggleGroupItem>
                ),
              )}
            </ToggleGroup>
            {fixed ? (
              <p className="text-sm text-muted-foreground">
                {t("community.staffChallenges.fixed")}
              </p>
            ) : null}
            {problem("counts")}
            {form.counts === "test" ? (
              <SettingLine>
                <span>{t("community.staffChallenges.bestIn")}</span>
                <Pick
                  label={t("community.staffChallenges.whichTest")}
                  value={form.test}
                  choices={choices.tests}
                  wrong={Boolean(problems?.test)}
                  disabled={fixed}
                  onPick={(test) => set({ test })}
                />
              </SettingLine>
            ) : (
              <SettingLine says={t("community.staffChallenges.targetEmpty")}>
                <Typed
                  label={t("community.staffChallenges.howMany")}
                  value={form.target}
                  wrong={Boolean(problems?.target)}
                  onChange={(target) => set({ target })}
                />
                {form.counts === "log" ? (
                  <Pick
                    label={t("community.staffChallenges.whatTheyLog")}
                    value={form.unit}
                    choices={UNITS}
                    wrong={Boolean(problems?.unit)}
                    disabled={fixed}
                    onPick={(next) => set({ unit: next as ChallengeForm["unit"] })}
                  />
                ) : (
                  <span>{noun}</span>
                )}
                {form.counts === "classes" && choices.classTypes.length ? (
                  <>
                    <span>{t("community.staffChallenges.of")}</span>
                    <Pick
                      label={t("community.staffChallenges.whichClasses")}
                      value={someTypes ? SOME : ANY}
                      disabled={fixed}
                      choices={[
                        { value: ANY, label: t("community.staffChallenges.anyType") },
                        { value: SOME, label: t("community.staffChallenges.someTypes") },
                      ]}
                      onPick={(next) => {
                        setSomeTypes(next === SOME);
                        if (next === ANY) set({ classTypes: [] });
                      }}
                    />
                  </>
                ) : null}
              </SettingLine>
            )}
            {problem("target")}
            {problem("unit")}
            {problem("test")}
            {form.counts === "classes" && someTypes ? (
              <ToggleGroup
                type="multiple"
                variant="outline"
                spacing={2}
                className="flex-wrap"
                aria-label={t("community.staffChallenges.whichClasses")}
                disabled={fixed}
                value={form.classTypes}
                onValueChange={(classTypes) => set({ classTypes })}
              >
                {choices.classTypes.map((one) => (
                  <ToggleGroupItem
                    key={one.value}
                    value={one.value}
                    className="rounded-full px-3.5 phone:h-11"
                  >
                    {form.classTypes.includes(one.value) ? <CheckIcon /> : null}
                    {one.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : null}
            <SettingLine says={t("community.staffChallenges.earlier")}>
              <span>{t("community.staffChallenges.from")}</span>
              <Day
                label={t("community.staffChallenges.firstDay")}
                value={form.from}
                wrong={Boolean(problems?.dates && !form.from)}
                onChange={(from) => set({ from })}
              />
              <span>{t("community.staffChallenges.for")}</span>
              <Pick
                label={t("community.staffChallenges.howLong")}
                value={form.weeks}
                choices={[...LENGTHS, OWN_DAY].map((value) => ({
                  value,
                  label:
                    value === OWN_DAY
                      ? t("community.staffChallenges.untilADay")
                      : lengthWords(value),
                }))}
                onPick={(weeks) => set({ weeks })}
              />
              {form.weeks === OWN_DAY ? (
                <Day
                  label={t("community.staffChallenges.lastDay")}
                  value={form.until}
                  wrong={Boolean(problems?.dates)}
                  onChange={(until) => set({ until })}
                />
              ) : null}
            </SettingLine>
            {problem("dates")}
            {shows("joinUntil", form.joinUntil) ? (
              <SettingLine says={t("community.staffChallenges.joinUntilSays")}>
                <span>{t("community.staffChallenges.joinUntil")}</span>
                <Day
                  label={t("community.staffChallenges.joinUntil")}
                  value={form.joinUntil}
                  wrong={Boolean(problems?.joinUntil)}
                  onChange={(joinUntil) => set({ joinUntil })}
                />
              </SettingLine>
            ) : null}
            {problem("joinUntil")}
          </Section>

          <Section title={t("community.staffChallenges.whoCanJoin")}>
            <WhoPick
              value={form.who}
              onChange={(who) => set({ who: { ...form.who, ...who } })}
              proofs={choices.proofs}
              plans={choices.plans}
              problem={problems?.who ?? null}
            />
            <AgesPick value={form.ages} onChange={(ages) => set({ ages })} />
            <SettingLine says={t("community.staffChallenges.priceSays")}>
              <span>{t("community.staffChallenges.pricePlan", { symbol })}</span>
              <Typed
                label={t("community.staffChallenges.pricePlanLabel")}
                value={form.price}
                wrong={Boolean(problems?.price)}
                onChange={(price) => set({ price })}
              />
              <span>{t("community.staffChallenges.priceOther", { symbol })}</span>
              <Typed
                label={t("community.staffChallenges.priceOtherLabel")}
                value={form.otherPrice}
                wrong={Boolean(problems?.price)}
                onChange={(otherPrice) => set({ otherPrice })}
              />
            </SettingLine>
            {problem("price")}
          </Section>

          <Section title={t("community.staffChallenges.finish")}>
            <SettingLine>
              <span>{t("community.staffChallenges.theyGet")}</span>
              <Pick
                label={t("community.staffChallenges.finish")}
                value={form.prize}
                choices={PRIZES}
                onPick={(prize) => set({ prize: prize as ChallengeForm["prize"] })}
              />
              {form.prize === "credit" ? (
                <>
                  <span>{symbol}</span>
                  <Typed
                    label={t("community.staffChallenges.creditAmount")}
                    value={form.prizeCredit}
                    wrong={Boolean(problems?.prize)}
                    onChange={(prizeCredit) => set({ prizeCredit })}
                  />
                </>
              ) : form.prize === "none" ? null : (
                <Typed
                  wide
                  label={
                    form.prize === "draw"
                      ? t("community.staffChallenges.drawFor")
                      : t("community.staffChallenges.whatItIs")
                  }
                  value={form.prizeText}
                  wrong={Boolean(problems?.prize)}
                  onChange={(prizeText) => set({ prizeText })}
                />
              )}
            </SettingLine>
            {problem("prize")}
            {form.prize === "none" ? null : (
              <p className="text-sm text-muted-foreground">
                {t("community.staffChallenges.giveSays")}
              </p>
            )}
            <Switched
              label={t("community.staffChallenges.shoutOut")}
              says={t("community.staffChallenges.shoutOutSays")}
              on={form.shoutOut}
              onChange={(shoutOut) => set({ shoutOut })}
            />
          </Section>

          <Section title={t("community.staffChallenges.together")}>
            <Switched
              label={t("community.staffChallenges.board")}
              says={t("community.staffChallenges.boardSays")}
              on={form.board}
              onChange={(board) => set({ board })}
            />
            {form.board && form.counts !== "test" ? (
              <Switched
                label={t("community.staffChallenges.bands")}
                says={t("community.staffChallenges.bandsSays")}
                on={form.bands}
                onChange={(bands) => set({ bands })}
              />
            ) : null}
            <Switched
              label={t("community.staffChallenges.group")}
              says={t("community.staffChallenges.groupSays")}
              on={form.group}
              onChange={(group) => set({ group })}
            />
            {form.group ? (
              <Switched
                label={t("community.staffChallenges.chat")}
                says={t("community.staffChallenges.chatSays")}
                on={form.chat}
                onChange={(chat) => set({ chat })}
              />
            ) : null}
            {shows("program", form.program) && choices.programs.length ? (
              <SettingLine>
                <span>{t("community.staffChallenges.program")}</span>
                <Pick
                  label={t("community.staffChallenges.program")}
                  value={form.program || NONE}
                  choices={[
                    { value: NONE, label: t("community.staffChallenges.noProgram") },
                    ...choices.programs,
                  ]}
                  onPick={(next) => set({ program: next === NONE ? "" : next })}
                />
              </SettingLine>
            ) : null}
          </Section>

          {shows("about", form.about) ? (
            <Field need="optional" className="w-full gap-2">
              <FieldLabel htmlFor={`${id}-about`}>
                {t("community.staffChallenges.about")}
              </FieldLabel>
              <Textarea
                id={`${id}-about`}
                rows={3}
                maxLength={1000}
                value={form.about}
                onChange={(e) => set({ about: e.target.value })}
              />
            </Field>
          ) : null}
          {shows("picture", form.picture) ? (
            <SettingLine>
              <span>{t("community.staffChallenges.picture")}</span>
              <Pick
                label={t("community.staffChallenges.picture")}
                value={form.picture ?? NONE}
                choices={[
                  { value: NONE, label: t("community.staffChallenges.noPicture") },
                  ...choices.pictures,
                ]}
                onPick={(next) => set({ picture: next === NONE ? null : next })}
              />
            </SettingLine>
          ) : null}
          <div className="flex flex-wrap gap-x-4">
            {shows("joinUntil", form.joinUntil) ? null : (
              <Add onClick={() => show("joinUntil")}>
                {t("community.staffChallenges.addJoinUntil")}
              </Add>
            )}
            {shows("about", form.about) ? null : (
              <Add onClick={() => show("about")}>{t("community.staffChallenges.addAbout")}</Add>
            )}
            {shows("picture", form.picture) || !choices.pictures.length ? null : (
              <Add onClick={() => show("picture")}>{t("community.staffChallenges.addPicture")}</Add>
            )}
            {shows("program", form.program) || !choices.programs.length ? null : (
              <Add onClick={() => show("program")}>{t("community.staffChallenges.addProgram")}</Add>
            )}
          </div>
        </div>
        <aside className="desk:sticky desk:top-4 desk:self-start">
          <ChallengePreview
            shown={previewOf(
              form,
              {
                test: choices.tests.find((one) => one.value === form.test)?.label ?? null,
                plans: new Map(choices.plans.map((one) => [one.value, one.label])),
              },
              currency,
            )}
            picture={form.picture ? `/api/media/${encodeURIComponent(form.picture)}?w=800` : null}
          />
        </aside>
      </div>
      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("community.staffChallenges.leaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("community.staffChallenges.leaveLine")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("community.staffChallenges.keepEditing")}</AlertDialogCancel>
            <AlertDialogAction onClick={back.onBack}>
              {t("community.staffChallenges.leaveIt")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Add({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" className="-ml-3 phone:h-11" onClick={onClick}>
      <PlusIcon />
      {children}
    </Button>
  );
}
