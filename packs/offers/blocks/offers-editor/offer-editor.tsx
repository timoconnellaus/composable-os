// The offer editor (stage 170, ADR 2302): what they get, who can have it and when, on one screen,
// with what people see beside it. What a business rarely sets sits behind a "+" link until it is
// opened or holds something. It holds what is typed (the pack's offer-form.ts) and saves it whole
// with `x.offers.saveOffer`; who qualifies and what is charged is the host's.
// Drawn from the mock-up .kim/mockups/gym/offers/gym.html, "New offer".
import { formatMajor } from "@composable-os/client";
import {
  asksChildren,
  type Example,
  GIVES,
  type Gives,
  type OfferForm,
  type OfferNames,
  type OfferProblems,
  type OffersHooks,
  offerInput,
  offerProblems,
  onPlans,
  PLAN,
  SOLD_LABELS,
  type SoldObject,
} from "@composable-os/pack-offers/client";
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
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { WhoPick } from "../ui-who-pick/who-pick.tsx";
import { OfferPreview } from "./offer-preview.tsx";

export type Choice = { value: string; label: string };
type Hooks = Pick<OffersHooks, "useSaveOffer" | "usePauseOffer" | "useEndOffer">;

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      {title ? <h2 className="text-base font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

function Sentence({
  before,
  after,
  choices,
  value,
  onPick,
}: {
  before: string;
  after?: string;
  choices: readonly Choice[];
  value: string;
  onPick: (value: string) => void;
}) {
  return (
    <SettingSentence
      control="pick"
      before={before}
      hasAfter={after !== undefined}
      after={after ?? ""}
      value={choices.find((c) => c.value === value)?.label ?? value}
      selectTriggerProps={{ value, onValueChange: onPick }}
      selectTriggerChildren={choices.map((c) => (
        <SelectItem key={c.value} value={c.value}>
          {c.label}
        </SelectItem>
      ))}
    />
  );
}

/** Choices to press: any number of them, or `one`. */
function Chips({
  label,
  choices,
  value,
  onChange,
  one = false,
}: {
  label: string;
  choices: readonly Choice[];
  value: string[];
  onChange: (value: string[]) => void;
  one?: boolean;
}) {
  const items = choices.map((c) => (
    <ToggleGroupItem key={c.value} value={c.value} className="rounded-full px-3.5 max-sm:h-11">
      {value.includes(c.value) && !one ? <CheckIcon /> : null}
      {c.label}
    </ToggleGroupItem>
  ));
  const look = {
    variant: "outline",
    spacing: 2,
    className: "flex-wrap",
    "aria-label": label,
  } as const;
  return one ? (
    <ToggleGroup
      type="single"
      {...look}
      value={value[0] ?? ""}
      // Pressing the one chosen again leaves it chosen.
      onValueChange={(next) => next && onChange([next])}
    >
      {items}
    </ToggleGroup>
  ) : (
    <ToggleGroup type="multiple" {...look} value={value} onValueChange={onChange}>
      {items}
    </ToggleGroup>
  );
}

function AddLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" className="-ml-3 max-sm:h-11" onClick={onClick}>
      <PlusIcon />
      {children}
    </Button>
  );
}

/** A number in a line of words: "[20] % off". */
function Amount({
  before,
  after,
  label,
  value,
  wrong,
  onChange,
}: {
  before?: string | undefined;
  after?: string | undefined;
  label: string;
  value: string;
  wrong: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <span className="flex items-center gap-2 text-sm">
      {before ? <span>{before}</span> : null}
      <Input
        className="w-24 max-sm:h-11"
        inputMode="decimal"
        autoComplete="off"
        maxLength={12}
        aria-label={label}
        aria-invalid={wrong ? true : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {after ? <span>{after}</span> : null}
    </span>
  );
}

const PAYMENTS: Choice[] = [
  { value: "1", label: "the first payment" },
  ...Array.from({ length: 11 }, (_, at) => ({
    value: String(at + 2),
    label: `the first ${at + 2} payments`,
  })),
  { value: "every", label: "every payment" },
];
const EACH: Choice[] = [
  { value: "1", label: "once" },
  ...[2, 3, 5, 10].map((n) => ({ value: String(n), label: `${n} times` })),
  { value: "any", label: "as often as they like" },
];
/** Those choices, with the one held when it is not among them. */
const withHeld = (choices: Choice[], held: string, label: (n: string) => string): Choice[] =>
  choices.some((c) => c.value === held)
    ? choices
    : [...choices, { value: held, label: label(held) }];

const TEXT_GIFT = "words";

type Extra = "ages" | "count" | "spend" | "note";

export function OfferEditor({
  offers,
  start,
  title,
  sold,
  plans,
  passes,
  proofs,
  names,
  examplesOf,
  currency,
  older,
  proofsHref,
  backHref,
  recordHref,
  onBack,
  onSaved,
}: {
  offers: Hooks;
  start: OfferForm;
  title: string;
  /** What this business has for an offer to be on. */
  sold: readonly SoldObject[];
  plans: readonly Choice[];
  passes: readonly Choice[];
  proofs: readonly Choice[];
  names: OfferNames;
  /** What it is on that has a price, for the preview. */
  examplesOf: (form: OfferForm) => Example[];
  currency: string | null;
  /** Who it was for before offers had their own choices, kept as it is. */
  older: string | null;
  proofsHref?: string | undefined;
  backHref?: string | undefined;
  recordHref?: string | undefined;
  onBack: () => void;
  onSaved: (words: string) => void;
}) {
  const [form, setForm] = useState(start);
  const [problems, setProblems] = useState<OfferProblems | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<Extra>>(new Set());
  const [ending, setEnding] = useState(false);
  const [ownFrom, setOwnFrom] = useState(start.from !== "");
  const [ownUntil, setOwnUntil] = useState(start.until !== "");
  const save = offers.useSaveOffer();
  const pause = offers.usePauseOffer();
  const end = offers.useEndOffer();
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  const busy = save.isPending || pause.isPending || end.isPending;

  const set = (change: Partial<OfferForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setProblems(null);
    setRefused(null);
  };
  const open = (extra: Extra) => setOpened((was) => new Set([...was, extra]));
  const shows: Record<Extra, boolean> = {
    ages: opened.has("ages") || form.ages !== null,
    count: opened.has("count") || form.totalUses !== "",
    spend: opened.has("spend") || form.minSpend !== "",
    note: opened.has("note") || form.note !== "",
  };
  const symbol = formatMajor(0, currency).replace(/[\d.,\s]/g, "") || "$";
  const gives: Record<Gives, string> = {
    percent: "% off",
    amount: `${symbol} off`,
    price: "Set price",
    free: "Something free",
  };

  async function tell(done: Promise<unknown>, words: string) {
    setRefused(null);
    try {
      await done;
      onSaved(words);
    } catch (e) {
      setRefused(e instanceof Error && e.message ? e.message : "That wasn't saved. Try again.");
    }
  }

  function saveAs(live: boolean) {
    const missing = offerProblems(form, live || form.state === "active");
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
    void tell(
      save.mutateAsync(offerInput(form, live)),
      live && form.state !== "active" ? `${name} is on sale` : `${name} saved`,
    );
  }

  const children = (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        {(
          [
            ["second", "Second child"],
            ["third", "Third child"],
            ["later", "Each child after"],
          ] as const
        ).map(([field, label]) => (
          <Field key={field} className="w-40 gap-1.5">
            <FieldLabel htmlFor={`${id}-${field}`} className="font-normal">
              {label}, % off
            </FieldLabel>
            <Input
              id={`${id}-${field}`}
              className="max-sm:h-11"
              inputMode="decimal"
              autoComplete="off"
              maxLength={5}
              aria-invalid={problems?.children ? true : undefined}
              value={form[field]}
              onChange={(e) => set({ [field]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      {problems?.children ? <FieldError>{problems.children}</FieldError> : null}
      <p className="text-sm text-muted-foreground">
        For as long as the first child's plan runs. When a child joins or leaves, it's worked out
        again from the next payment, and the parent is told first. Leave these empty to take the
        percentage above off every child's plan.
      </p>
    </div>
  );

  return (
    <div className="flex flex-col">
      <PageHeader
        title={title}
        back={
          <PageBack
            href={backHref ?? "#"}
            onClick={(e) => {
              e.preventDefault();
              onBack();
            }}
          >
            <PageBackMark />
            Offers
          </PageBack>
        }
        actions={
          <>
            {form.state === "active" ? (
              <Button
                variant="outline"
                className="max-sm:h-11"
                disabled={busy}
                onClick={() =>
                  void tell(
                    pause.mutateAsync({ discountId: form.offerId ?? "" }),
                    `${start.name} is paused`,
                  )
                }
              >
                Pause
              </Button>
            ) : (
              <Button
                variant="outline"
                className="max-sm:h-11"
                disabled={busy}
                onClick={() => saveAs(false)}
              >
                {form.state === "draft" ? "Save draft" : "Save"}
              </Button>
            )}
            <Button className="max-sm:h-11" disabled={busy} onClick={() => saveAs(true)}>
              {form.state === "active" ? "Save" : "Put it on sale"}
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
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input
                id={`${id}-name`}
                autoComplete="off"
                className="max-sm:h-11"
                maxLength={120}
                aria-invalid={problems?.name ? true : undefined}
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
              />
              {problems?.name ? <FieldError>{problems.name}</FieldError> : null}
            </Field>
          </Section>

          <Section title="What they get">
            <Chips
              one
              label="What they get"
              choices={GIVES.map((value) => ({ value, label: gives[value] }))}
              value={[form.gives]}
              onChange={([value]) => set({ gives: value as Gives })}
            />
            {form.gives === "percent" ? (
              <Amount
                label="Percentage off"
                after="% off"
                value={form.percent}
                wrong={Boolean(problems?.gives)}
                onChange={(percent) => set({ percent })}
              />
            ) : form.gives === "free" ? (
              <>
                {passes.length ? (
                  <Sentence
                    before="They get"
                    choices={[{ value: TEXT_GIFT, label: "something else" }, ...passes]}
                    value={form.giftPass || TEXT_GIFT}
                    onPick={(value) => set({ giftPass: value === TEXT_GIFT ? "" : value })}
                  />
                ) : null}
                {form.giftPass ? (
                  <p className="text-sm text-muted-foreground">
                    The pass is theirs once they've paid.
                  </p>
                ) : (
                  <Field className="w-full gap-2">
                    <FieldLabel htmlFor={`${id}-gift`}>What it is, as they read it</FieldLabel>
                    <Input
                      id={`${id}-gift`}
                      autoComplete="off"
                      className="max-sm:h-11"
                      maxLength={120}
                      aria-invalid={problems?.gives ? true : undefined}
                      value={form.gift}
                      onChange={(e) => set({ gift: e.target.value })}
                    />
                    <p className="text-sm text-muted-foreground">
                      You hand it over at the desk. It's shown on their page until you do.
                    </p>
                  </Field>
                )}
              </>
            ) : (
              <Amount
                label={form.gives === "amount" ? "Amount off" : "Price"}
                before={symbol}
                after={form.gives === "amount" ? "off" : "each"}
                value={form.amount}
                wrong={Boolean(problems?.gives)}
                onChange={(amount) => set({ amount })}
              />
            )}
            {problems?.gives ? <FieldError>{problems.gives}</FieldError> : null}
            {sold.length > 1 ? (
              <>
                <span className="text-sm font-medium">
                  {form.gives === "free" ? "When they buy" : "On"}
                </span>
                <Chips
                  label={form.gives === "free" ? "When they buy" : "On"}
                  choices={sold.map((value) => ({ value, label: SOLD_LABELS[value] }))}
                  value={form.on}
                  onChange={(value) => set({ on: sold.filter((one) => value.includes(one)) })}
                />
              </>
            ) : null}
            {problems?.on ? <FieldError>{problems.on}</FieldError> : null}
            {onPlans(form) ? (
              <>
                <div className="flex flex-wrap items-center gap-x-2">
                  {form.gives === "free" ? null : (
                    <Sentence
                      before="Off"
                      choices={withHeld(
                        PAYMENTS,
                        form.payments || "every",
                        (n) => `the first ${n} payments`,
                      )}
                      value={form.payments || "every"}
                      onPick={(value) => set({ payments: value === "every" ? "" : value })}
                    />
                  )}
                  {plans.length > 1 || form.somePlans ? (
                    <Sentence
                      before={form.gives === "free" ? "On" : "of"}
                      choices={[
                        { value: "every", label: "every plan" },
                        { value: "some", label: "some plans" },
                      ]}
                      value={form.somePlans ? "some" : "every"}
                      onPick={(value) => set({ somePlans: value === "some" })}
                    />
                  ) : null}
                </div>
                {problems?.payments ? <FieldError>{problems.payments}</FieldError> : null}
                {form.somePlans ? (
                  <Chips
                    label="Which plans"
                    choices={plans}
                    value={form.plans}
                    onChange={(value) => set({ plans: value })}
                  />
                ) : null}
                {problems?.plans ? <FieldError>{problems.plans}</FieldError> : null}
              </>
            ) : null}
          </Section>

          <Section title="Who can have it">
            <WhoPick
              value={form.who}
              onChange={(who) => set({ who: { ...form.who, ...who } })}
              proofs={proofs}
              plans={sold.includes(PLAN) ? plans : []}
              proofsHref={proofsHref}
              problem={problems?.who ?? null}
              {...(asksChildren(form) ? { extra: { families: children } } : {})}
            />
            {shows.ages ? (
              <AgesPick value={form.ages} onChange={(ages) => set({ ages })} />
            ) : (
              <AddLink
                onClick={() => {
                  open("ages");
                  set({ ages: { from: 16, to: null, in: "years" } });
                }}
              >
                Ages
              </AddLink>
            )}
            {older ? (
              <p className="text-sm text-muted-foreground">
                Also only for: {older}.{" "}
                {recordHref ? (
                  <a className="font-medium text-primary-ink underline" href={recordHref}>
                    Change it on its record
                  </a>
                ) : null}
              </p>
            ) : null}
          </Section>

          <Section title="When">
            <div className="flex flex-wrap items-center gap-x-3">
              <Sentence
                before="From"
                choices={[
                  { value: "today", label: "today" },
                  { value: "day", label: "a day" },
                ]}
                value={ownFrom ? "day" : "today"}
                onPick={(value) => {
                  setOwnFrom(value === "day");
                  if (value === "today") set({ from: "" });
                }}
              />
              {ownFrom ? (
                <Input
                  type="date"
                  className="w-auto max-sm:h-11"
                  aria-label="First day"
                  aria-invalid={problems?.dates ? true : undefined}
                  value={form.from}
                  onChange={(e) => set({ from: e.target.value })}
                />
              ) : null}
              <Sentence
                before="to"
                choices={[
                  { value: "none", label: "no end" },
                  { value: "day", label: "a day" },
                ]}
                value={ownUntil ? "day" : "none"}
                onPick={(value) => {
                  setOwnUntil(value === "day");
                  if (value === "none") set({ until: "" });
                }}
              />
              {ownUntil ? (
                <Input
                  type="date"
                  className="w-auto max-sm:h-11"
                  aria-label="Last day"
                  aria-invalid={problems?.dates ? true : undefined}
                  value={form.until}
                  onChange={(e) => set({ until: e.target.value })}
                />
              ) : null}
            </div>
            {problems?.dates ? <FieldError>{problems.dates}</FieldError> : null}
            <Sentence
              before="Each person can use it"
              choices={withHeld(EACH, form.perPerson || "any", (n) => `${n} times`)}
              value={form.perPerson || "any"}
              onPick={(value) => set({ perPerson: value === "any" ? "" : value })}
            />
            {shows.count ? (
              <Amount
                before="Stop after"
                after="have used it"
                label="Stop after this many have used it"
                value={form.totalUses}
                wrong={Boolean(problems?.limits)}
                onChange={(totalUses) => set({ totalUses: totalUses.replace(/\D/g, "") })}
              />
            ) : null}
            {shows.spend ? (
              <Amount
                before={`When they spend ${symbol}`}
                after="or more"
                label="The least they spend"
                value={form.minSpend}
                wrong={Boolean(problems?.limits)}
                onChange={(minSpend) => set({ minSpend })}
              />
            ) : null}
            {problems?.limits ? <FieldError>{problems.limits}</FieldError> : null}
            {form.byCode ? (
              <Field className="w-full max-w-md gap-2">
                <FieldLabel htmlFor={`${id}-code`}>Code</FieldLabel>
                <Input
                  id={`${id}-code`}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="uppercase max-sm:h-11"
                  maxLength={64}
                  aria-invalid={problems?.code ? true : undefined}
                  value={form.code}
                  onChange={(e) => set({ code: e.target.value })}
                />
                {problems?.code ? <FieldError>{problems.code}</FieldError> : null}
                <p className="text-sm text-muted-foreground">
                  One word anyone may type. For codes that work once each, leave this empty and
                  save, then make them on the offer's record.
                </p>
              </Field>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <span>{form.byCode ? "Comes off with a code." : "Comes off by itself."}</span>
              <Button
                type="button"
                variant="link"
                className="px-0 max-sm:h-11"
                onClick={() => set({ byCode: !form.byCode })}
              >
                {form.byCode ? "Take it off by itself instead" : "Use a code instead"}
              </Button>
            </div>
          </Section>

          {shows.note ? (
            <Section title="Note">
              <Field need="optional" className="w-full gap-2">
                <FieldLabel htmlFor={`${id}-note`}>For staff only</FieldLabel>
                <Textarea
                  id={`${id}-note`}
                  rows={2}
                  maxLength={2000}
                  value={form.note}
                  onChange={(e) => set({ note: e.target.value })}
                />
              </Field>
            </Section>
          ) : null}

          <Section>
            <div className="flex flex-wrap gap-x-4">
              {shows.count ? null : <AddLink onClick={() => open("count")}>Limit how many</AddLink>}
              {shows.spend ? null : (
                <AddLink onClick={() => open("spend")}>Least they spend</AddLink>
              )}
              {shows.note ? null : <AddLink onClick={() => open("note")}>Note for staff</AddLink>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4">
              {recordHref ? (
                <Button asChild variant="link" className="px-0 max-sm:h-11">
                  <a href={recordHref}>Its record and single-use codes</a>
                </Button>
              ) : null}
              {form.offerId ? (
                <Button
                  type="button"
                  variant="link"
                  className="px-0 text-destructive-ink max-sm:h-11"
                  disabled={busy}
                  onClick={() => setEnding(true)}
                >
                  End this offer
                </Button>
              ) : null}
            </div>
          </Section>
        </div>
        <aside className="desk:sticky desk:top-4 desk:self-start">
          <OfferPreview form={form} names={names} examples={examplesOf(form)} currency={currency} />
        </aside>
      </div>
      <AlertDialog open={ending} onOpenChange={setEnding}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End {start.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Nobody new can have it, and it can't go back on sale. People who already have it keep
              it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                void tell(
                  end.mutateAsync({ discountId: form.offerId ?? "" }),
                  `${start.name} has ended`,
                )
              }
            >
              End it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
